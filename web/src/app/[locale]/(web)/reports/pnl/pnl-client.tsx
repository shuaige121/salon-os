'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import useSWR from 'swr';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import {
  buildEmployeePnlFromOrders,
  type EmployeePnlDerivedRow,
  type EmployeeStatus
} from '@/lib/fixtures/reports';
import type { Nationality } from '@/lib/fixtures/types';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

/**
 * Fetcher derives rows from the ORDERS fixture (AF4 · task #1). When the API
 * lands this swaps to a network call; the `EmployeePnlDerivedRow` shape is a
 * pure superset of `EmployeePnlRow`, so the table code is stable.
 */
async function fetchPnl(): Promise<EmployeePnlDerivedRow[]> {
  return buildEmployeePnlFromOrders();
}

const NATIONALITIES: Array<Nationality | 'all'> = [
  'all',
  'SGP',
  'MYS',
  'CHN',
  'other'
];

/** Short YYYY-MM-DD from an ISO date string. Returns em-dash when null. */
function shortDate(iso: string | null): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

/** Map status → Badge variant for a consistent colour language. */
function statusBadgeVariant(s: EmployeeStatus): 'success' | 'outline' | 'default' {
  if (s === 'active') return 'success';
  if (s === 'inactive') return 'outline';
  return 'default';
}

export function PnlClient({ locale: _locale }: { locale: string }) {
  const t = useTranslations('reports.pnl');
  const tCols = useTranslations('reports.pnl.columns');
  const tFilt = useTranslations('reports.pnl.filters');
  const tNat = useTranslations('reports.pnl.nat');

  const { data } = useSWR('employee-pnl', fetchPnl);
  const rows = data ?? [];

  const [nationality, setNationality] = useState<Nationality | 'all'>('all');
  const [store, setStore] = useState('');
  const [hasSalaryOnly, setHasSalaryOnly] = useState(false);

  const storeOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => r.stores.forEach((s) => set.add(s)));
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    return rows
      .filter((r) => (nationality === 'all' ? true : r.nationality === nationality))
      .filter((r) => (store ? r.stores.includes(store) : true))
      .filter((r) => (hasSalaryOnly ? r.hasSalary : true))
      .sort((a, b) => b.profit3yCents - a.profit3yCents);
  }, [rows, nationality, store, hasSalaryOnly]);

  const summary = useMemo(() => {
    let profit = 0;
    let loss = 0;
    for (const r of filtered) {
      if (r.profit3yCents >= 0) profit += 1;
      else loss += 1;
    }
    return { total: filtered.length, profit, loss };
  }, [filtered]);

  return (
    <div className="flex flex-col gap-4">
      {/* Filters */}
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
          <div className="space-y-1">
            <Label>{tFilt('nationality')}</Label>
            <select
              value={nationality}
              onChange={(e) => setNationality(e.target.value as Nationality | 'all')}
              className="flex h-10 w-full rounded-sm border border-border bg-surface-elev px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
            >
              {NATIONALITIES.map((n) => (
                <option key={n} value={n}>
                  {n === 'all' ? '—' : tNat(n)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{tFilt('store')}</Label>
            <select
              value={store}
              onChange={(e) => setStore(e.target.value)}
              className="flex h-10 w-full rounded-sm border border-border bg-surface-elev px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
            >
              <option value="">—</option>
              {storeOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{tFilt('hasSalary')}</Label>
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-sm border border-border bg-surface-elev px-3 text-sm">
              <input
                type="checkbox"
                checked={hasSalaryOnly}
                onChange={(e) => setHasSalaryOnly(e.target.checked)}
                className="size-4 accent-[color:var(--color-primary)]"
              />
              <span className="text-foreground-soft">{tFilt('hasSalary')}</span>
            </label>
          </div>
        </CardContent>
      </Card>

      <p className="px-1 text-xs text-foreground-soft">
        {t('summary', {
          total: summary.total,
          profit: summary.profit,
          loss: summary.loss
        })}
      </p>

      {/* Desktop table */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1200px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">{tCols('employee')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('nationality')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('firstOrder')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('lastOrder')}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('tenureMonths')}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('serviceCount')}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('serviceRevenue')}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('monthlyCost')}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">{tCols('est3y')}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('profit3y')}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('refundTouches')}
                  </th>
                  <th className="px-4 py-3 font-medium">{tCols('status')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const isLoss = r.profit3yCents < 0;
                  return (
                    <tr
                      key={r.id}
                      className={cn(
                        'border-b border-border/50 transition-colors hover:bg-accent/40',
                        isLoss &&
                          'bg-[color-mix(in_oklch,var(--color-danger)_6%,var(--color-surface-elev))]'
                      )}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/staff/${r.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {r.name}
                        </Link>
                        <div className="text-xs text-foreground-soft">
                          {r.stores.join(' · ')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.nationality === 'SGP' ? 'default' : 'outline'}>
                          {tNat(r.nationality)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-xs text-foreground-soft">
                        {shortDate(r.firstOrderDate)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-xs text-foreground-soft">
                        {shortDate(r.lastOrderDate)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {r.tenureMonths === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          formatNumber(r.tenureMonths)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatNumber(r.serviceCountConsume)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCents(r.serviceRevenueCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground-soft">
                        {formatCents(r.monthlyTotalCostCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground-soft">
                        {formatCents(r.estTotalCost3yCents)}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono tabular-nums font-semibold',
                          isLoss ? 'text-danger' : 'text-success'
                        )}
                      >
                        {formatCents(r.profit3yCents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {r.refundTouches > 0 ? (
                          <Badge variant="danger">{r.refundTouches}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={statusBadgeVariant(r.status)}
                          className={cn(
                            r.status === 'unknown' &&
                              'bg-[color-mix(in_oklch,var(--color-warn)_22%,var(--color-surface))] text-[color-mix(in_oklch,var(--color-warn)_55%,var(--color-foreground))]'
                          )}
                        >
                          {t(`status_${r.status}`)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Mobile card list — entire card tinted by status (AF4 task #3). */}
      <div className="flex flex-col gap-3 md:hidden">
        {filtered.map((r) => {
          const isLoss = r.profit3yCents < 0;
          const statusTint =
            r.status === 'inactive'
              ? 'bg-[color-mix(in_oklch,var(--color-muted)_30%,var(--color-surface-elev))]'
              : r.status === 'unknown'
                ? 'bg-[color-mix(in_oklch,var(--color-warn)_8%,var(--color-surface-elev))]'
                : undefined;
          return (
            <Card
              key={r.id}
              className={cn(
                statusTint,
                isLoss &&
                  !statusTint &&
                  'bg-[color-mix(in_oklch,var(--color-danger)_6%,var(--color-surface-elev))]'
              )}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/staff/${r.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                    <div className="text-xs text-foreground-soft">
                      {r.stores.join(' · ')}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={r.nationality === 'SGP' ? 'default' : 'outline'}>
                      {tNat(r.nationality)}
                    </Badge>
                    <Badge
                      variant={statusBadgeVariant(r.status)}
                      className={cn(
                        r.status === 'unknown' &&
                          'bg-[color-mix(in_oklch,var(--color-warn)_22%,var(--color-surface))] text-[color-mix(in_oklch,var(--color-warn)_55%,var(--color-foreground))]'
                      )}
                    >
                      {t(`status_${r.status}`)}
                    </Badge>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-foreground-soft">
                      {tCols('tenureMonths')}
                    </div>
                    <div className="font-mono tabular-nums">
                      {r.tenureMonths === null ? '—' : formatNumber(r.tenureMonths)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-foreground-soft">
                      {tCols('lastOrder')}
                    </div>
                    <div className="font-mono tabular-nums text-xs">
                      {shortDate(r.lastOrderDate)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-foreground-soft">
                      {tCols('serviceCount')}
                    </div>
                    <div className="font-mono tabular-nums">
                      {formatNumber(r.serviceCountConsume)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-foreground-soft">
                      {tCols('serviceRevenue')}
                    </div>
                    <div className="font-mono tabular-nums">
                      {formatCents(r.serviceRevenueCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-foreground-soft">
                      {tCols('monthlyCost')}
                    </div>
                    <div className="font-mono tabular-nums">
                      {formatCents(r.monthlyTotalCostCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-foreground-soft">
                      {tCols('profit3y')}
                    </div>
                    <div
                      className={cn(
                        'font-mono tabular-nums font-semibold',
                        isLoss ? 'text-danger' : 'text-success'
                      )}
                    >
                      {formatCents(r.profit3yCents)}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
