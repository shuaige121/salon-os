'use client';

import { useCallback, useMemo, useState } from 'react';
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
import { isLiveMode, apiFetch } from '@/lib/api';
import { monthlyTotalCostCents, estTotalCost3yCents } from '@/lib/fixtures/staff';

type ApiEmpPnl = {
  id: string;
  name: string;
  nationality: string;
  monthlyBaseCents: number | null;
  revenueCents: number;
  orderCount: number;
};
function apiToPnlRow(e: ApiEmpPnl): EmployeePnlDerivedRow {
  const cost = {
    monthlyBaseCents: e.monthlyBaseCents,
    nationality: e.nationality as Nationality,
    levyCentsMonthly: null,
    serviceRevenueCents: e.revenueCents
  };
  const monthly = monthlyTotalCostCents(cost) ?? 0;
  const est3y = estTotalCost3yCents(cost) ?? 0;
  return {
    id: e.id,
    name: e.name,
    nationality: e.nationality as Nationality,
    stores: [],
    serviceCountConsume: e.orderCount,
    serviceRevenueCents: e.revenueCents,
    monthlyBaseCents: e.monthlyBaseCents,
    monthlyTotalCostCents: monthly,
    estTotalCost3yCents: est3y,
    profit3yCents: e.revenueCents - est3y,
    refundTouches: 0,
    hasSalary: e.monthlyBaseCents != null,
    serviceCountAll: e.orderCount,
    firstOrderDate: null,
    lastOrderDate: null,
    tenureMonths: null,
    status: (e.orderCount > 0 ? 'active' : 'inactive') as EmployeeStatus,
    hiredAt: null
  };
}

/**
 * Rows derive from the ORDERS fixture (AF4 · task #1). `hiredAtByCode` is built
 * server-side (from the server-only roster) and injected, so this client never
 * imports STAFF_FIXTURES. When the API lands this swaps to a network call; the
 * `EmployeePnlDerivedRow` shape is a pure superset of `EmployeePnlRow`.
 */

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

// ── AF4 · task #4: sortable columns + status filter ────────────────────────

type SortKey =
  | 'employee'
  | 'nationality'
  | 'firstOrder'
  | 'lastOrder'
  | 'tenureMonths'
  | 'serviceCount'
  | 'serviceRevenue'
  | 'monthlyCost'
  | 'est3y'
  | 'profit3y'
  | 'refundTouches'
  | 'status';

type SortDir = 'asc' | 'desc';

/**
 * Status filter presets. "all" is the default — it shows active + inactive and
 * hides unknown (per AF4 task #4 spec). The separate "unknown" preset lets
 * admins drill into employees who never made an order.
 */
type StatusFilter = 'all' | 'active' | 'inactive' | 'unknown';

const STATUS_FILTERS: StatusFilter[] = ['all', 'active', 'inactive', 'unknown'];

/** Normalised sort value per column. Null-safe; null pushed to end in desc. */
function sortValue(r: EmployeePnlDerivedRow, key: SortKey): number | string {
  switch (key) {
    case 'employee':
      return r.name;
    case 'nationality':
      return r.nationality;
    case 'firstOrder':
      return r.firstOrderDate ?? '';
    case 'lastOrder':
      return r.lastOrderDate ?? '';
    case 'tenureMonths':
      return r.tenureMonths ?? -1;
    case 'serviceCount':
      return r.serviceCountConsume;
    case 'serviceRevenue':
      return r.serviceRevenueCents;
    case 'monthlyCost':
      return r.monthlyTotalCostCents;
    case 'est3y':
      return r.estTotalCost3yCents;
    case 'profit3y':
      return r.profit3yCents;
    case 'refundTouches':
      return r.refundTouches;
    case 'status':
      // active (2) > inactive (1) > unknown (0) so desc puts active first
      return r.status === 'active' ? 2 : r.status === 'inactive' ? 1 : 0;
  }
}

export function PnlClient({
  locale: _locale,
  hiredAtByCode
}: {
  locale: string;
  hiredAtByCode: Record<string, string>;
}) {
  const t = useTranslations('reports.pnl');
  const tCols = useTranslations('reports.pnl.columns');
  const tFilt = useTranslations('reports.pnl.filters');
  const tNat = useTranslations('reports.pnl.nat');

  const { data } = useSWR('employee-pnl', async () => {
    if (isLiveMode()) {
      const res = await apiFetch<{ data: ApiEmpPnl[] }>('/reports/employee-pnl');
      return res.data.map(apiToPnlRow);
    }
    return buildEmployeePnlFromOrders(undefined, undefined, hiredAtByCode);
  });
  const rows = data ?? [];

  const [nationality, setNationality] = useState<Nationality | 'all'>('all');
  const [store, setStore] = useState('');
  const [hasSalaryOnly, setHasSalaryOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('profit3y');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const storeOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => r.stores.forEach((s) => set.add(s)));
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const base = rows
      .filter((r) => (nationality === 'all' ? true : r.nationality === nationality))
      .filter((r) => (store ? r.stores.includes(store) : true))
      .filter((r) => (hasSalaryOnly ? r.hasSalary : true))
      .filter((r) => {
        if (statusFilter === 'all') return r.status !== 'unknown'; // spec: hide unknown
        return r.status === statusFilter;
      });

    const sorted = [...base].sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
      else cmp = String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [rows, nationality, store, hasSalaryOnly, statusFilter, sortKey, sortDir]);

  /** Click a column header — toggle direction if same key, else set + desc. */
  const toggleSort = useCallback(
    (key: SortKey) => {
      if (key === sortKey) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDir('desc');
      }
    },
    [sortKey]
  );

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return ' ';
    return sortDir === 'asc' ? ' ↑' : ' ↓';
  };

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
      {/* Filters — nationality / store / hasSalary toggle / status chips */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5">
          <div className="grid gap-4 sm:grid-cols-3">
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
          </div>

          {/* Status chip group — AF4 task #4 */}
          <div className="space-y-1">
            <Label>{tFilt('filter_status')}</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tFilt('filter_status')}>
              {STATUS_FILTERS.map((s) => {
                const selected = statusFilter === s;
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setStatusFilter(s)}
                    className={cn(
                      'inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface-elev text-foreground-soft hover:bg-accent'
                    )}
                  >
                    {s === 'all' ? tFilt('status_all') : t(`status_${s}`)}
                  </button>
                );
              })}
            </div>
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

      {/* Desktop table — sortable headers (AF4 task #4) */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1200px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <SortableTh
                    k="employee"
                    label={tCols('employee')}
                    sortKey={sortKey}
                    indicator={sortIndicator('employee')}
                    onClick={toggleSort}
                  />
                  <SortableTh
                    k="nationality"
                    label={tCols('nationality')}
                    sortKey={sortKey}
                    indicator={sortIndicator('nationality')}
                    onClick={toggleSort}
                  />
                  <SortableTh
                    k="firstOrder"
                    label={tCols('firstOrder')}
                    sortKey={sortKey}
                    indicator={sortIndicator('firstOrder')}
                    onClick={toggleSort}
                  />
                  <SortableTh
                    k="lastOrder"
                    label={tCols('lastOrder')}
                    sortKey={sortKey}
                    indicator={sortIndicator('lastOrder')}
                    onClick={toggleSort}
                  />
                  <SortableTh
                    k="tenureMonths"
                    label={tCols('tenureMonths')}
                    sortKey={sortKey}
                    indicator={sortIndicator('tenureMonths')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="serviceCount"
                    label={tCols('serviceCount')}
                    sortKey={sortKey}
                    indicator={sortIndicator('serviceCount')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="serviceRevenue"
                    label={tCols('serviceRevenue')}
                    sortKey={sortKey}
                    indicator={sortIndicator('serviceRevenue')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="monthlyCost"
                    label={tCols('monthlyCost')}
                    sortKey={sortKey}
                    indicator={sortIndicator('monthlyCost')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="est3y"
                    label={tCols('est3y')}
                    sortKey={sortKey}
                    indicator={sortIndicator('est3y')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="profit3y"
                    label={tCols('profit3y')}
                    sortKey={sortKey}
                    indicator={sortIndicator('profit3y')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="refundTouches"
                    label={tCols('refundTouches')}
                    sortKey={sortKey}
                    indicator={sortIndicator('refundTouches')}
                    onClick={toggleSort}
                    align="right"
                  />
                  <SortableTh
                    k="status"
                    label={tCols('status')}
                    sortKey={sortKey}
                    indicator={sortIndicator('status')}
                    onClick={toggleSort}
                  />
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

/**
 * Clickable sortable column header. Shows an arrow when its column is active;
 * a blank char keeps the width stable across sorts (avoid layout shift).
 */
function SortableTh({
  k,
  label,
  sortKey,
  indicator,
  onClick,
  align
}: {
  k: SortKey;
  label: string;
  sortKey: SortKey;
  indicator: string;
  onClick: (k: SortKey) => void;
  align?: 'right';
}) {
  const active = sortKey === k;
  return (
    <th
      scope="col"
      className={cn(
        'px-4 py-3 font-medium',
        align === 'right' && 'text-right'
      )}
    >
      <button
        type="button"
        onClick={() => onClick(k)}
        className={cn(
          'inline-flex items-center gap-1 uppercase tracking-wide text-xs font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 rounded-sm',
          active && 'text-foreground'
        )}
        aria-sort={active ? (indicator.includes('↑') ? 'ascending' : 'descending') : 'none'}
      >
        <span>{label}</span>
        <span aria-hidden="true" className="inline-block w-3 text-right font-mono">
          {indicator.trim()}
        </span>
      </button>
    </th>
  );
}
