'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import useSWR from 'swr';
import { AlertTriangle, Eye, RefreshCcw, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import {
  EMPLOYEE_OPTIONS,
  ORDERS,
  PAYMENT_METHOD_OPTIONS,
  STORE_OPTIONS
} from '@/lib/fixtures/orders';
import type {
  AuditStatus,
  Order,
  OrderType,
  PaymentMethod
} from '@/lib/fixtures/types';
import { formatCents, formatDateSGT } from '@/lib/fixtures/format';
import { isLiveMode, apiFetch } from '@/lib/api';

const TAB_ORDER: Array<'all' | OrderType> = [
  'all',
  'consume',
  'topup',
  'open_card',
  'package_sale',
  'card_refund',
  'voucher'
];

const PER_PAGE = 100;

interface Filters {
  tab: 'all' | OrderType;
  startDate: string;
  endDate: string;
  storeId: string;
  employeeId: string;
  paymentMethod: string;
  amountMin: string;
  amountMax: string;
  orderSnQuery: string;
}

const EMPTY_FILTERS: Filters = {
  tab: 'all',
  startDate: '',
  endDate: '',
  storeId: '',
  employeeId: '',
  paymentMethod: '',
  amountMin: '',
  amountMax: '',
  orderSnQuery: ''
};

// Map a backend order → the bills Order shape (live demo mode).
const METHOD_MAP: Record<string, PaymentMethod> = {
  card_balance: '卡金',
  cash: '现金',
  paynow: 'PayNow',
  visa: 'Visa',
  times_card: 'other',
  voucher: 'other'
};
type ApiOrder = {
  id: string;
  member_id: string | null;
  store_id: string | null;
  employee_id: string | null;
  total_cents: number | string;
  gst_cents: number | string;
  items_json: Array<{ name?: string; qty?: number; unitPriceCents?: number }>;
  payments_json: Array<{ method?: string; amountCents?: number }>;
  created_at: string;
};
function apiToOrder(o: ApiOrder): Order {
  const items = Array.isArray(o.items_json) ? o.items_json : [];
  const payments = Array.isArray(o.payments_json) ? o.payments_json : [];
  const created = String(o.created_at);
  const firstMethod = payments[0]?.method;
  return {
    orderSn: o.id,
    type: 'consume' as OrderType,
    paymentAmount: Number(o.total_cents) || 0,
    gstCents: Number(o.gst_cents) || 0,
    paymentMethod: (firstMethod && METHOD_MAP[firstMethod]) || 'other',
    paymentItem: payments.map((p) => ({
      name: (p.method && METHOD_MAP[p.method]) || 'other',
      amount: Math.round(Number(p.amountCents) || 0)
    })),
    store: o.store_id ?? '—',
    storeId: o.store_id ?? '',
    memberName: o.member_id,
    memberId: o.member_id,
    serviceEmployeeName: o.employee_id ?? '',
    serviceEmployeeId: o.employee_id ?? '',
    settler: 'Demo',
    settlerId: 'usr_demo',
    orderDate: created.slice(0, 10),
    createTime: created.slice(0, 19).replace('T', ' '),
    audit: 1 as AuditStatus,
    items: items.map((it, i) => {
      const unit = Math.round(Number(it.unitPriceCents) || 0);
      const qty = Math.max(1, Math.round(Number(it.qty) || 1));
      return {
        id: `${o.id}_${i}`,
        productName: String(it.name ?? '-'),
        employeeName: '',
        isCommissioned: false,
        quantity: qty,
        unitPrice: unit,
        subtotal: unit * qty
      };
    })
  };
}

// SWR fetcher — live orders from the backend when in a demo session, else the
// in-memory sample fixtures.
async function fetchOrders(): Promise<Order[]> {
  if (isLiveMode()) {
    const res = await apiFetch<{ data: ApiOrder[] }>('/orders?limit=50');
    return res.data.map(apiToOrder);
  }
  return ORDERS;
}

function applyFilters(orders: Order[], f: Filters): Order[] {
  return orders.filter((o) => {
    if (f.tab !== 'all' && o.type !== f.tab) return false;
    if (f.startDate && o.orderDate < f.startDate) return false;
    if (f.endDate && o.orderDate > f.endDate) return false;
    if (f.storeId && o.storeId !== f.storeId) return false;
    if (
      f.employeeId &&
      o.serviceEmployeeId !== f.employeeId &&
      o.settlerId !== f.employeeId
    )
      return false;
    if (f.paymentMethod && o.paymentMethod !== (f.paymentMethod as PaymentMethod))
      return false;
    if (f.amountMin !== '') {
      const min = Number(f.amountMin);
      if (!Number.isNaN(min) && Math.abs(o.paymentAmount) / 100 < min)
        return false;
    }
    if (f.amountMax !== '') {
      const max = Number(f.amountMax);
      if (!Number.isNaN(max) && Math.abs(o.paymentAmount) / 100 > max)
        return false;
    }
    if (
      f.orderSnQuery &&
      !o.orderSn.toLowerCase().includes(f.orderSnQuery.toLowerCase())
    )
      return false;
    return true;
  });
}

function typeBadgeVariant(t: OrderType) {
  switch (t) {
    case 'consume':
      return 'default';
    case 'topup':
    case 'package_sale':
    case 'open_card':
      return 'success';
    case 'card_refund':
    case 'voucher':
      return 'danger';
    default:
      return 'default';
  }
}

function auditBadgeVariant(a: AuditStatus) {
  if (a === 2) return 'danger';
  if (a === 3) return 'danger';
  if (a === 1) return 'success';
  return 'outline';
}

function isEarlyMorning(createTime: string) {
  const hh = Number(createTime.slice(11, 13));
  return hh < 6;
}

export function BillsClient({ locale }: { locale: string }) {
  const t = useTranslations('bills');
  const tTabs = useTranslations('bills.tabs');
  const tCols = useTranslations('bills.columns');
  const tAudit = useTranslations('bills.audit');
  const tFilt = useTranslations('bills.filters');
  const tPage = useTranslations('bills.pagination');
  const tWarn = useTranslations('bills.warning');

  const { data, isLoading } = useSWR('orders', fetchOrders);
  const orders = data ?? [];

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => applyFilters(orders, filters), [orders, filters]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const pageSlice = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  function patch<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }

  function reset() {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }

  const dateLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';

  return (
    <div className="flex flex-col gap-4">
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

      {/* Filters */}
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
              <select
                value={filters.storeId}
                onChange={(e) => patch('storeId', e.target.value)}
                className="flex h-10 w-full rounded-sm border border-border bg-surface-elev px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              >
                <option value="">{tFilt('allStores')}</option>
                {STORE_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>{tFilt('employee')}</Label>
              <select
                value={filters.employeeId}
                onChange={(e) => patch('employeeId', e.target.value)}
                className="flex h-10 w-full rounded-sm border border-border bg-surface-elev px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              >
                <option value="">{tFilt('allEmployees')}</option>
                {EMPLOYEE_OPTIONS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>{tFilt('payment')}</Label>
              <select
                value={filters.paymentMethod}
                onChange={(e) => patch('paymentMethod', e.target.value)}
                className="flex h-10 w-full rounded-sm border border-border bg-surface-elev px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              >
                <option value="">{tFilt('allPayments')}</option>
                {PAYMENT_METHOD_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>{tFilt('amountMin')}</Label>
              <Input
                type="number"
                inputMode="numeric"
                value={filters.amountMin}
                onChange={(e) => patch('amountMin', e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="space-y-1">
              <Label>{tFilt('amountMax')}</Label>
              <Input
                type="number"
                inputMode="numeric"
                value={filters.amountMax}
                onChange={(e) => patch('amountMax', e.target.value)}
                placeholder="9999"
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
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={reset} className="gap-2">
              <X className="size-4" />
              {tFilt('clear')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">{tCols('orderSn')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('type')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('date')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('store')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('service')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('settler')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('payment')}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {tCols('amount')}
                  </th>
                  <th className="px-4 py-3 font-medium">{tCols('audit')}</th>
                  <th className="px-4 py-3 font-medium">{tCols('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">
                      <RefreshCcw className="mx-auto size-4 animate-spin" aria-hidden />
                    </td>
                  </tr>
                )}
                {!isLoading && pageSlice.length === 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-10 text-center text-muted-foreground"
                    >
                      {t('empty')}
                    </td>
                  </tr>
                )}
                {pageSlice.map((o, i) => {
                  const isRefund = o.type === 'card_refund' || o.paymentAmount < 0;
                  const earlyMorning = isEarlyMorning(o.createTime);
                  return (
                    <tr
                      key={o.orderSn}
                      className={cn(
                        'border-b border-border/50 transition-colors hover:bg-accent/40',
                        i % 2 === 1 && 'bg-surface/40',
                        isRefund && 'bg-[color-mix(in_oklch,var(--color-danger)_6%,var(--color-surface-elev))]',
                        earlyMorning &&
                          !isRefund &&
                          'bg-[color-mix(in_oklch,var(--color-warn)_10%,var(--color-surface-elev))]'
                      )}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/bills/${o.orderSn}`}
                          className="font-mono text-[13px] text-primary hover:underline"
                        >
                          {o.orderSn}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={typeBadgeVariant(o.type)}>
                          {tTabs(o.type)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-foreground-soft">
                        {formatDateSGT(o.orderDate, dateLocale)}
                      </td>
                      <td className="px-4 py-3">{o.store}</td>
                      <td className="px-4 py-3">{o.serviceEmployeeName}</td>
                      <td className="px-4 py-3 text-foreground-soft">{o.settler}</td>
                      <td className="px-4 py-3">{o.paymentMethod}</td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono tabular-nums',
                          o.paymentAmount < 0 && 'text-danger'
                        )}
                      >
                        {formatCents(o.paymentAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <Badge variant={auditBadgeVariant(o.audit)}>
                            {tAudit(
                              o.audit === 0
                                ? 'normal'
                                : o.audit === 1
                                ? 'reviewed'
                                : o.audit === 2
                                ? 'void'
                                : 'abnormal'
                            )}
                          </Badge>
                          {(isRefund || earlyMorning) && (
                            <AlertTriangle
                              className={cn(
                                'size-3.5 shrink-0',
                                isRefund ? 'text-danger' : 'text-warn'
                              )}
                              aria-label={isRefund ? tWarn('refund') : tWarn('earlyMorning')}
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
                          <Link href={`/bills/${o.orderSn}`}>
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
          {tPage('showing', { count: filtered.length, page })}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {tPage('prev')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            {tPage('next')}
          </Button>
        </div>
      </div>
    </div>
  );
}
