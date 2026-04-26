'use client';

/**
 * P5-C3 · Bill detail page — live D1 client.
 *
 * Replaces the fixture-backed single-order lookup in `bills/[sn]/page.tsx`.
 * Before this wire-up, every real click on `/bills` drilled into the detail
 * page and saw "未找到该订单" because live orders have SNs like `X202604220001`
 * while the seeded fixture held `Z*` SNs. 4/4 ops personas flagged BLOCKING.
 *
 * Design notes:
 *
 *   - Uses `useOrderDetail(sn)` (TanStack Query) so the state machine
 *     (loading / error / 404 / success) mirrors the list view.
 *   - Preserves the P5-B1 RefundActions island (client component gated by
 *     useSession()) and the SGT/UTC attribution card. Refund button is
 *     suppressed automatically when `has_active_refund=true` (set by the
 *     API — we've already refunded this one) OR when the row IS a refund
 *     (`is_refund=1`, which can't be refunded twice).
 *   - Numeric amounts land as `string` from the wire (bigint-as-string);
 *     we `Number(x)` at the edge before passing to `formatCents`.
 *   - Badge semantics borrowed from `bills-client.tsx` so the same visual
 *     vocabulary (kind colour / status chip) applies end-to-end.
 */

import { useTranslations } from 'next-intl';
import { ArrowLeft, Printer, RefreshCcw, XOctagon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import {
  formatCents,
  formatDateSGT,
  formatDateTimeSGT
} from '@/lib/fixtures/format';
import { RefundActions } from '@/components/bills/refund-actions';
import { useOrderDetail } from '@/hooks/use-order-detail';
import { ApiError } from '@/lib/api/client';
import type { OrderDetail } from '@/lib/api/orders';

interface BillDetailClientProps {
  sn: string;
  locale: string;
}

/**
 * Kind → badge variant. Mirrors the list-page mapping — `refund` from the
 * wire collapses into 'danger', `consume` → 'default', card sales → 'success'.
 * Unknown kinds (if the DB grows new values) fall through to 'default'.
 */
function kindBadgeVariant(
  kind: string
): 'default' | 'success' | 'danger' {
  switch (kind) {
    case 'consume':
      return 'default';
    case 'topup':
    case 'open_card':
    case 'package_sale':
      return 'success';
    case 'refund':
    case 'voucher':
      return 'danger';
    default:
      return 'default';
  }
}

/** Status chip variant. `void` is destructive; `refunded` on the original
 * row (where is_refund=0) is also shown as destructive so staff see at a
 * glance this order has been credited back. */
function statusBadgeVariant(
  status: string,
  isRefund: 0 | 1
): 'default' | 'success' | 'danger' | 'outline' {
  if (status === 'void' || status === 'refunded') return 'danger';
  if (isRefund === 1) return 'danger';
  if (status === 'posted') return 'success';
  return 'outline';
}

/**
 * Map the backend's canonical `kind` enum to the bills.tabs i18n keys. The
 * list page already does the same mapping via `kindForTab`; kept inline
 * here to avoid the cross-import.
 */
function tabKeyForKind(kind: string): string {
  if (kind === 'refund') return 'card_refund';
  return kind;
}

export function BillDetailClient({ sn, locale }: BillDetailClientProps) {
  const t = useTranslations('bills');
  const tTabs = useTranslations('bills.tabs');
  const tCols = useTranslations('bills.columns');

  const query = useOrderDetail(sn);
  const dateLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';

  // Loading state — mirrors the list page's spinner affordance.
  if (query.isPending) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-10">
        <h1 className="font-display text-3xl italic text-foreground">
          {t('detail.title')}
        </h1>
        <Card>
          <CardContent className="flex items-center gap-3 p-6">
            <RefreshCcw className="size-4 animate-spin" aria-hidden />
            <CardDescription>{t('state.loading')}</CardDescription>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 404 / not-found-by-sn or forbidden (403) → render the fallback card.
  // 403 deliberately collapses into the same "not found" copy so a manager
  // clicking a cross-store link from a stale tab doesn't leak the fact the
  // order exists — matches the AC: "Manager views bill from other store → 403".
  if (query.isError) {
    const status =
      query.error instanceof ApiError ? query.error.status : 500;
    if (status === 404 || status === 403) {
      return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-10">
          <h1 className="font-display text-3xl italic text-foreground">
            {t('detail.title')}
          </h1>
          <Card>
            <CardContent className="p-6">
              <CardTitle className="text-lg">{t('detail.notFound')}</CardTitle>
              <CardDescription className="font-mono text-xs mt-2">
                {sn}
              </CardDescription>
              <div className="mt-4">
                <Button asChild variant="outline">
                  <Link
                    href="/bills"
                    className="inline-flex items-center gap-2"
                  >
                    <ArrowLeft className="size-4" aria-hidden />
                    {t('detail.backToList')}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }
    // Other errors — surface the message with a retry button.
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-10">
        <h1 className="font-display text-3xl italic text-foreground">
          {t('detail.title')}
        </h1>
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-col gap-3 p-6 text-sm">
            <CardTitle className="text-base text-destructive">
              {t('state.errorTitle')}
            </CardTitle>
            <CardDescription>
              {query.error?.message || t('state.errorDefault')}
            </CardDescription>
            <div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => query.refetch()}
                disabled={query.isFetching}
              >
                {t('state.retry')}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Happy path — type-narrowed from above guards.
  const order: OrderDetail = query.data;
  const orderSn = order.order_sn ?? order.manual_no ?? order.id;
  const netCents = Number(order.net_cents);
  const grossCents = Number(order.gross_cents);
  const gstCents = Number(order.gst_cents);
  const isRefund = order.is_refund === 1;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 lg:px-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <Button asChild variant="ghost" size="sm" className="-ml-2 gap-2">
            <Link href="/bills">
              <ArrowLeft className="size-4" aria-hidden />
              {t('detail.backToList')}
            </Link>
          </Button>
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('detail.title')}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-foreground-soft">
            <span className="font-mono text-foreground">{orderSn}</span>
            <Separator orientation="vertical" className="h-4" />
            <Badge variant={kindBadgeVariant(order.kind)}>
              {tTabs(tabKeyForKind(order.kind))}
            </Badge>
            <Badge
              variant={statusBadgeVariant(order.status, order.is_refund)}
            >
              {t(
                `audit.${
                  order.status === 'void'
                    ? 'void'
                    : order.is_refund === 1 || order.status === 'refunded'
                      ? 'abnormal'
                      : order.status === 'posted'
                        ? 'reviewed'
                        : 'normal'
                }`
              )}
            </Badge>
            <Separator orientation="vertical" className="h-4" />
            <span>{formatDateTimeSGT(order.transaction_at, dateLocale)}</span>
          </div>
        </div>
        <div
          className={cn(
            'rounded-lg border px-5 py-3 text-right font-mono text-2xl font-semibold tabular-nums',
            isRefund
              ? 'border-[color-mix(in_oklch,var(--color-danger)_30%,transparent)] bg-[color-mix(in_oklch,var(--color-danger)_8%,var(--color-surface))] text-danger'
              : 'border-border bg-surface text-foreground'
          )}
        >
          {formatCents(netCents)}
        </div>
      </div>

      {/* Customer + store */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <CardDescription>{t('detail.customer')}</CardDescription>
            <div className="mt-2 flex items-center gap-2">
              {order.customer_name ? (
                <>
                  <span className="font-serif text-xl">
                    {order.customer_name}
                  </span>
                  <Badge variant="success">{t('detail.member')}</Badge>
                  {order.customer_id && (
                    <span className="font-mono text-xs text-foreground-soft">
                      {order.customer_id}
                    </span>
                  )}
                </>
              ) : (
                <Badge variant="outline">{t('detail.walkIn')}</Badge>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <CardDescription>{tCols('store')}</CardDescription>
            <div className="mt-2">
              <span className="font-serif text-xl">
                {order.store_name ?? order.store_id}
              </span>
              <span className="ml-2 font-mono text-xs text-foreground-soft">
                {order.store_id}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs uppercase tracking-wide text-foreground-soft">
                  {tCols('service')}
                </div>
                <div>
                  {order.operator_name ??
                    order.legacy_operator_name ??
                    order.operator_id ??
                    '—'}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-foreground-soft">
                  {tCols('settler')}
                </div>
                <div>{order.cashier_name ?? order.cashier_id ?? '—'}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Line items */}
      <Card>
        <CardContent className="p-0">
          <div className="border-b border-border px-5 py-3 text-xs uppercase tracking-wide text-foreground-soft">
            {t('detail.lineItems')}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-2 font-medium">{tCols('service')}</th>
                <th className="px-4 py-2 font-medium">
                  {t('detail.commissioned')}
                </th>
                <th className="px-4 py-2 text-right font-medium">
                  {t('detail.qty')}
                </th>
                <th className="px-4 py-2 text-right font-medium">
                  {t('detail.unitPrice')}
                </th>
                <th className="px-4 py-2 text-right font-medium">
                  {t('detail.subtotal')}
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-xs text-foreground-soft"
                  >
                    {t('empty')}
                  </td>
                </tr>
              )}
              {order.items.map((li) => {
                const unit = Number(li.unit_price_cents);
                const subtotal = Number(li.line_total_cents);
                const commission = Number(li.commission_cents);
                const hasCommission = commission > 0;
                return (
                  <tr key={li.id} className="border-b border-border/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {li.name}
                      </div>
                      {li.assigned_stylist_name && (
                        <div className="text-xs text-foreground-soft">
                          {li.assigned_stylist_name}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {hasCommission ? (
                        <Badge variant="success">
                          {t('detail.commissioned')}
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          {t('detail.notCommissioned')}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {li.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatCents(unit)}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-mono tabular-nums font-semibold',
                        subtotal < 0 && 'text-danger'
                      )}
                    >
                      {formatCents(subtotal)}
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-3 text-right text-xs uppercase tracking-wide text-foreground-soft"
                >
                  {t('detail.totalAmount')}
                </td>
                <td
                  className={cn(
                    'px-4 py-3 text-right font-mono text-lg font-semibold tabular-nums',
                    netCents < 0 && 'text-danger'
                  )}
                >
                  {formatCents(netCents)}
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Payment split */}
      {order.payments.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <CardDescription>{t('detail.payments')}</CardDescription>
            <div className="mt-3 flex flex-wrap gap-2">
              {order.payments.map((p) => {
                const amt = Number(p.amount_cents);
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-sm',
                      amt < 0 && 'border-danger/30'
                    )}
                  >
                    <span className="font-medium text-foreground">
                      {p.method_label ?? p.method_id ?? '—'}
                    </span>
                    <span
                      className={cn(
                        'font-mono tabular-nums',
                        amt < 0 && 'text-danger'
                      )}
                    >
                      {formatCents(amt)}
                    </span>
                  </div>
                );
              })}
              {/* GST line — synthesised from gst_cents when > 0 so we retain
                  visual parity with the fixture's split-by-method rendering. */}
              {gstCents !== 0 && (
                <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-sm">
                  <span className="font-medium text-foreground">GST</span>
                  <span className="font-mono tabular-nums">
                    {formatCents(gstCents)}
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Remarks (if any) */}
      {order.remarks && order.remarks.trim().length > 0 && (
        <Card>
          <CardContent className="p-5">
            <CardDescription>{t('detail.extension')}</CardDescription>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-surface p-4 font-mono text-xs whitespace-pre-wrap">
              {order.remarks}
            </pre>
          </CardContent>
        </Card>
      )}

      {/* Refund linkage — downstream (this row IS a refund) */}
      {order.refund_of_order_sn && (
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <CardDescription>{t('detail.refundOf')}</CardDescription>
              <Link
                href={`/bills/${order.refund_of_order_sn}`}
                className="mt-1 block font-mono text-primary hover:underline"
              >
                {order.refund_of_order_sn}
              </Link>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/bills/${order.refund_of_order_sn}`}>
                {t('detail.viewOriginal')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Refund linkage — upstream (this row HAS a refund). Lets staff
          navigate to the refund row directly and also explains visually
          why the Refund button below is suppressed. */}
      {order.has_active_refund && order.refund_sn && (
        <Card className="border-danger/30 bg-[color-mix(in_oklch,var(--color-danger)_6%,transparent)]">
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <CardDescription>{t('detail.refundOf')}</CardDescription>
              <Link
                href={`/bills/${order.refund_sn}`}
                className="mt-1 block font-mono text-danger hover:underline"
              >
                {order.refund_sn}
              </Link>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/bills/${order.refund_sn}`}>
                {t('detail.viewOriginal')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* P5-B1 · SGT/UTC attribution row. zhuangyan does midnight refunds so
          the business_date (SGT, what finance reconciles on) and the raw
          transaction_at (UTC, what goes into exports) sit side-by-side. */}
      <Card>
        <CardContent className="grid gap-4 p-5 md:grid-cols-2">
          <div>
            <CardDescription>{t('detail.businessDate')}</CardDescription>
            <div className="mt-1 font-mono text-lg text-foreground">
              {order.business_date}
            </div>
          </div>
          <div>
            <CardDescription>{t('detail.transactionAt')}</CardDescription>
            <div className="mt-1 font-mono text-sm text-foreground-soft">
              {order.transaction_at}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="gap-2">
          <Printer className="size-4" aria-hidden /> {t('detail.print')}
        </Button>
        <Button variant="outline" className="gap-2 text-danger">
          <XOctagon className="size-4" aria-hidden /> {t('detail.void')}
        </Button>
        {/* P5-B1 · Refund button. Hidden when:
              - this row is already a refund (can't refund a credit);
              - this row already has an active child refund (API would 409);
              - status != posted (API would NOT_REFUNDABLE).
            Permission gating lives inside RefundActions (useSession + can). */}
        {!isRefund && !order.has_active_refund && (
          <RefundActions
            sn={orderSn}
            maxCents={Math.abs(netCents)}
            status={
              order.status === 'posted' ||
              order.status === 'void' ||
              order.status === 'refunded'
                ? (order.status as 'posted' | 'void' | 'refunded')
                : 'posted'
            }
          />
        )}
      </div>

      <p className="text-xs text-foreground-soft">
        {formatDateSGT(order.business_date, dateLocale)}
      </p>
    </div>
  );
}
