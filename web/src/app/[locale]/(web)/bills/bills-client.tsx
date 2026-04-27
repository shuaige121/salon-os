'use client';

/**
 * Salon OS · Bills (orders) list — D3 live wire-up.
 *
 * Replaces the A2 `ORDERS` fixture with the live `/api/orders` endpoint.
 * The previous fixture-rich filter bar had employee / payment / amount
 * controls that relied on fields the v1 backend does not yet surface
 * (normalised employee names per order, settler identity, payment-method
 * enums). Rather than ship half-wired UI we drop those controls and keep
 * the four controls the contract mandates:
 *
 *   - tab row (all / consume / topup / open_card / package_sale / refund /
 *     voucher) — maps to `?kind=` except for `all`.
 *   - date range (from / to) — server-side filter via `?from=&to=` on
 *     `txn_orders.business_date` (SGT-correct, hits `idx_orders_business_date`).
 *   - store id input — server-side `?storeId=`. The middleware still
 *     enforces that non-boss users can only read their own store.
 *   - order-number / customer search — `?q=`.
 *
 * Pagination and state-change fall back to D2's pattern: 4 states
 * (loading / error / empty / success) with `keepPreviousData` on page flip.
 *
 * The removed widgets (employee / payment / amount sliders) are not
 * deleted — they sit in git history at the same path; the `EMPLOYEE_OPTIONS`
 * / `PAYMENT_METHOD_OPTIONS` / `STORE_OPTIONS` fixture helpers still live in
 * `web/src/lib/fixtures/orders.ts` for reference. Per CLAUDE.md "no
 * premature deletion" they return in Phase 3 once the backend exposes the
 * normalised dimensions.
 */

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Eye, RefreshCcw, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { formatCents, formatDateSGT } from '@/lib/fixtures/format';
import { useOrders, type OrderRow } from '@/hooks/use-orders';

// Tab order — `all` clears the kind filter, rest map directly to the
// `kind` column on `txn_orders`. `card_refund` is legacy fixture terminology;
// the backend stores `refund` as `kind` with `is_refund=1`. We map it in the
// handler below so the UI label stays familiar while the wire uses `refund`.
const TAB_ORDER = [
  'all',
  'consume',
  'topup',
  'open_card',
  'package_sale',
  'card_refund',
  'voucher'
] as const;
type TabKey = (typeof TAB_ORDER)[number];

// Fixture → server `kind` mapping. `card_refund` is a UI-side synonym for
// actual `kind = 'refund'` rows. Everything else is 1:1.
function kindForTab(tab: TabKey): string | undefined {
  if (tab === 'all') return undefined;
  if (tab === 'card_refund') return 'refund';
  return tab;
}

const PER_PAGE = 20;

interface Filters {
  tab: TabKey;
  startDate: string;
  endDate: string;
  storeId: string;
  orderSnQuery: string;
}

const EMPTY_FILTERS: Filters = {
  tab: 'all',
  startDate: '',
  endDate: '',
  storeId: '',
  orderSnQuery: ''
};

/**
 * Badge colour for a given order kind. Mirrors the fixture UI so the new
 * live rows don't look visually distinct from how staff remember the demo.
 */
function kindBadgeVariant(kind: string): 'default' | 'success' | 'danger' {
  switch (kind) {
    case 'consume':
      return 'default';
    case 'topup':
    case 'package_sale':
    case 'open_card':
      return 'success';
    case 'refund':
    case 'voucher':
      return 'danger';
    default:
      return 'default';
  }
}

/**
 * Display status tag. The wire has `status` (posted/void/refunded) and a
 * boolean `is_refund`. Both matter for the UI — a `posted` row with
 * `is_refund=1` should still read as a refund; a `void` row overrides.
 */
function statusLabelKey(o: OrderRow): 'void' | 'abnormal' | 'reviewed' | 'normal' {
  if (o.status === 'void') return 'void';
  if (o.is_refund === 1) return 'abnormal';
  if (o.status === 'posted') return 'reviewed';
  return 'normal';
}

function statusBadgeVariant(k: ReturnType<typeof statusLabelKey>) {
  if (k === 'void' || k === 'abnormal') return 'danger';
  if (k === 'reviewed') return 'success';
  return 'outline';
}

/** Early-morning guard — still useful for ops warnings on live data. */
function isEarlyMorning(isoUtc: string): boolean {
  // The UI convention treats "early morning" as SGT 00:00–06:00. Convert
  // from the stored UTC string via the Date object and a SGT intl format.
  try {
    const d = new Date(isoUtc);
    const h = Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        hour12: false,
        timeZone: 'Asia/Singapore'
      }).format(d)
    );
    return h < 6;
  } catch {
    return false;
  }
}

export function BillsClient({ locale }: { locale: string }) {
  const t = useTranslations('bills');
  const tTabs = useTranslations('bills.tabs');
  const tCols = useTranslations('bills.columns');
  const tAudit = useTranslations('bills.audit');
  const tFilt = useTranslations('bills.filters');
  const tPage = useTranslations('bills.pagination');
  const tWarn = useTranslations('bills.warning');
  const tState = useTranslations('bills.state');

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  // Debounced search — matches D2/members convention (250ms).
  const [searchDebounced, setSearchDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(
      () => setSearchDebounced(filters.orderSnQuery.trim()),
      250
    );
    return () => clearTimeout(id);
  }, [filters.orderSnQuery]);

  // Reset to page 1 whenever any filter changes (including debounced search).
  // Without this, switching tabs while on page 3 of a larger result would
  // land users on an empty page of the new (smaller) result.
  useEffect(() => {
    setPage(1);
  }, [
    filters.tab,
    filters.startDate,
    filters.endDate,
    filters.storeId,
    searchDebounced
  ]);

  const query = useOrders({
    q: searchDebounced || undefined,
    storeId: filters.storeId || undefined,
    from: filters.startDate || undefined,
    to: filters.endDate || undefined,
    kind: kindForTab(filters.tab),
    page,
    limit: PER_PAGE
  });

  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];
  const totalPages = total === 0 ? 1 : Math.ceil(total / PER_PAGE);
  const hasActiveFilter =
    filters.tab !== 'all' ||
    filters.startDate !== '' ||
    filters.endDate !== '' ||
    filters.storeId !== '' ||
    filters.orderSnQuery !== '';

  function patch<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  function reset() {
    setFilters(EMPTY_FILTERS);
  }

  const dateLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';

  // Polish-6c — The page header `subtitle` used to be a static
  // "全部类型单据 · 500 条 demo 数据" string baked into messages/zh-CN.json.
  // With D3 wired to real `/api/orders`, that 500/demo number misled users
  // (actual total is ~57k). We now render a live banner here that swaps on
  // query state: loading → placeholder, success → real `total`, error →
  // fall back to the static subtitle already printed by page.tsx.
  const liveBanner = query.isPending
    ? t('subtitleLoading')
    : query.data
      ? t('subtitleCount', { total })
      : null;

  return (
    <div className="flex flex-col gap-4">
      {liveBanner && (
        <p className="text-sm text-foreground-soft tabular-nums" aria-live="polite">
          {liveBanner}
        </p>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t('title')}
        className="flex flex-wrap gap-2 border-b border-border pb-2"
      >
        {TAB_ORDER.map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={filters.tab === key}
            type="button"
            onClick={() => patch('tab', key)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              filters.tab === key
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-foreground-soft hover:bg-accent hover:text-foreground'
            )}
          >
            {tTabs(key)}
          </button>
        ))}
      </div>

      {/* Filters — D3 covers date range + store + search. Employee / payment /
          amount return in Phase 3 once the backend exposes them. */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label>{tFilt('start')}</Label>
              <Input
                type="date"
                value={filters.startDate}
                onChange={(e) => patch('startDate', e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>{tFilt('end')}</Label>
              <Input
                type="date"
                value={filters.endDate}
                onChange={(e) => patch('endDate', e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>{tFilt('store')}</Label>
              <Input
                type="text"
                value={filters.storeId}
                onChange={(e) => patch('storeId', e.target.value)}
                placeholder={tFilt('allStores')}
              />
            </div>
            <div className="space-y-1">
              <Label>{tFilt('orderSn')}</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  type="text"
                  value={filters.orderSnQuery}
                  onChange={(e) => patch('orderSnQuery', e.target.value)}
                  placeholder="Z2026..."
                  className="pl-9 font-mono"
                />
              </div>
            </div>
          </div>
          {hasActiveFilter && (
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={reset} className="gap-2">
                <X className="size-4" />
                {tFilt('clear')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Error state */}
      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle
              className="size-4 shrink-0 text-destructive"
              aria-hidden
            />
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

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">{tCols('orderSn')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('type')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('date')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('store')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('service')}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('amount')}
                  </th>
                  <th className="px-4 py-3 font-medium">{tCols('audit')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {query.isPending && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-muted-foreground"
                    >
                      <RefreshCcw
                        className="mx-auto size-4 animate-spin"
                        aria-hidden
                      />
                    </td>
                  </tr>
                )}
                {!query.isPending && !query.isError && items.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-muted-foreground"
                    >
                      {t('empty')}
                    </td>
                  </tr>
                )}
                {items.map((o, i) => {
                  const isRefund = o.is_refund === 1 || o.kind === 'refund';
                  const earlyMorning = isEarlyMorning(o.transaction_at);
                  const orderNumber = o.order_number ?? o.id;
                  const netCents = Number(o.net_cents);
                  const displayAmount = isRefund ? -Math.abs(netCents) : netCents;
                  const statusKey = statusLabelKey(o);
                  return (
                    <tr
                      key={o.id}
                      className={cn(
                        'border-b border-border/50 transition-colors hover:bg-accent/40',
                        i % 2 === 1 && 'bg-surface/40',
                        isRefund &&
                          'bg-[color-mix(in_oklch,var(--color-danger)_6%,var(--color-surface-elev))]',
                        earlyMorning &&
                          !isRefund &&
                          'bg-[color-mix(in_oklch,var(--color-warn)_10%,var(--color-surface-elev))]'
                      )}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/bills/${orderNumber}`}
                          className="font-mono text-[13px] text-primary hover:underline"
                        >
                          {orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={kindBadgeVariant(o.kind)}>
                          {/* Map `refund` back to `card_refund` label for UX
                              continuity with the A2 fixture labels. */}
                          {tTabs(
                            (o.kind === 'refund'
                              ? 'card_refund'
                              : (o.kind as TabKey)) as TabKey
                          )}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-foreground-soft">
                        {formatDateSGT(o.transaction_at, dateLocale)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {o.store_id}
                      </td>
                      <td className="px-4 py-3">
                        {o.customer_name ?? '—'}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono tabular-nums',
                          displayAmount < 0 && 'text-danger'
                        )}
                      >
                        {formatCents(displayAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <Badge variant={statusBadgeVariant(statusKey)}>
                            {tAudit(statusKey)}
                          </Badge>
                          {(isRefund || earlyMorning) && (
                            <AlertTriangle
                              className={cn(
                                'size-3.5 shrink-0',
                                isRefund ? 'text-danger' : 'text-warn'
                              )}
                              aria-label={
                                isRefund
                                  ? tWarn('refund')
                                  : tWarn('earlyMorning')
                              }
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="gap-1 text-primary"
                        >
                          <Link href={`/bills/${orderNumber}`}>
                            <Eye className="size-4" aria-hidden />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-sm">
        <div className="text-foreground-soft">
          {tPage('showing', { count: total, page })}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || query.isFetching}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {tPage('prev')}
          </Button>
          <span className="px-2 text-xs tabular-nums text-muted-foreground">
            {tState('pageOf', { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || query.isFetching}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            {tPage('next')}
          </Button>
        </div>
      </div>
    </div>
  );
}
