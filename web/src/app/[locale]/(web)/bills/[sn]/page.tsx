import { getTranslations } from 'next-intl/server';
import { ArrowLeft, Printer, XOctagon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Link } from '@/i18n/navigation';
import { findOrder } from '@/lib/fixtures/orders';
import {
  formatCents,
  formatDateSGT,
  formatDateTimeSGT
} from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';
import type { AuditStatus, OrderType } from '@/lib/fixtures/types';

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
  if (a === 2 || a === 3) return 'danger';
  if (a === 1) return 'success';
  return 'outline';
}

export default async function BillDetailPage({
  params
}: {
  params: Promise<{ locale: string; sn: string }>;
}) {
  const { locale, sn } = await params;
  const t = await getTranslations({ locale, namespace: 'bills' });
  const order = findOrder(sn);
  const dateLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';

  if (!order) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-10">
        <h1 className="font-display text-3xl italic text-foreground">
          {t('detail.title')}
        </h1>
        <Card>
          <CardContent className="p-6">
            <CardTitle className="text-lg">{t('detail.notFound')}</CardTitle>
            <CardDescription className="font-mono text-xs mt-2">{sn}</CardDescription>
            <div className="mt-4">
              <Button asChild variant="outline">
                <Link href="/bills" className="inline-flex items-center gap-2">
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

  const auditKey: keyof typeof auditMap =
    order.audit === 0
      ? 'normal'
      : order.audit === 1
      ? 'reviewed'
      : order.audit === 2
      ? 'void'
      : 'abnormal';

  const auditMap = {
    normal: 'normal',
    reviewed: 'reviewed',
    void: 'void',
    abnormal: 'abnormal'
  } as const;

  const isRefund = order.paymentAmount < 0;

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
            <span className="font-mono text-foreground">{order.orderSn}</span>
            <Separator orientation="vertical" className="h-4" />
            <Badge variant={typeBadgeVariant(order.type)}>
              {t(`tabs.${order.type}`)}
            </Badge>
            <Badge variant={auditBadgeVariant(order.audit)}>
              {t(`audit.${auditMap[auditKey]}`)}
            </Badge>
            <Separator orientation="vertical" className="h-4" />
            <span>{formatDateTimeSGT(order.createTime, dateLocale)}</span>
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
          {formatCents(order.paymentAmount)}
        </div>
      </div>

      {/* Customer + store */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <CardDescription>{t('detail.customer')}</CardDescription>
            <div className="mt-2 flex items-center gap-2">
              {order.memberName ? (
                <>
                  <span className="font-serif text-xl">{order.memberName}</span>
                  <Badge variant="success">{t('detail.member')}</Badge>
                  <span className="font-mono text-xs text-foreground-soft">
                    {order.memberId}
                  </span>
                </>
              ) : (
                <Badge variant="outline">{t('detail.walkIn')}</Badge>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <CardDescription>{t('columns.store')}</CardDescription>
            <div className="mt-2">
              <span className="font-serif text-xl">{order.store}</span>
              <span className="ml-2 font-mono text-xs text-foreground-soft">
                {order.storeId}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs uppercase tracking-wide text-foreground-soft">
                  {t('columns.service')}
                </div>
                <div>{order.serviceEmployeeName}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-foreground-soft">
                  {t('columns.settler')}
                </div>
                <div>{order.settler}</div>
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
                <th className="px-4 py-2 font-medium">{t('columns.service')}</th>
                <th className="px-4 py-2 font-medium">{t('detail.commissioned')}</th>
                <th className="px-4 py-2 text-right font-medium">{t('detail.qty')}</th>
                <th className="px-4 py-2 text-right font-medium">
                  {t('detail.unitPrice')}
                </th>
                <th className="px-4 py-2 text-right font-medium">
                  {t('detail.subtotal')}
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((li) => (
                <tr key={li.id} className="border-b border-border/50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{li.productName}</div>
                    <div className="text-xs text-foreground-soft">
                      {li.employeeName}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {li.isCommissioned ? (
                      <Badge variant="success">{t('detail.commissioned')}</Badge>
                    ) : (
                      <Badge variant="outline">{t('detail.notCommissioned')}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {li.quantity}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCents(li.unitPrice)}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-3 text-right font-mono tabular-nums font-semibold',
                      li.subtotal < 0 && 'text-danger'
                    )}
                  >
                    {formatCents(li.subtotal)}
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={4} className="px-4 py-3 text-right text-xs uppercase tracking-wide text-foreground-soft">
                  {t('detail.totalAmount')}
                </td>
                <td
                  className={cn(
                    'px-4 py-3 text-right font-mono text-lg font-semibold tabular-nums',
                    order.paymentAmount < 0 && 'text-danger'
                  )}
                >
                  {formatCents(order.paymentAmount)}
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Payment split */}
      <Card>
        <CardContent className="p-5">
          <CardDescription>{t('detail.payments')}</CardDescription>
          <div className="mt-3 flex flex-wrap gap-2">
            {order.paymentItem.map((p, i) => (
              <div
                key={`${p.name}-${i}`}
                className={cn(
                  'flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-sm',
                  p.amount < 0 && 'border-danger/30'
                )}
              >
                <span className="font-medium text-foreground">{p.name}</span>
                <span
                  className={cn(
                    'font-mono tabular-nums',
                    p.amount < 0 && 'text-danger'
                  )}
                >
                  {formatCents(p.amount)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Extension */}
      {order.extension && Object.keys(order.extension).length > 0 && (
        <Card>
          <CardContent className="p-5">
            <details>
              <summary className="cursor-pointer text-sm text-foreground-soft">
                {t('detail.extension')}
              </summary>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-surface p-4 font-mono text-xs">
                {JSON.stringify(order.extension, null, 2)}
              </pre>
            </details>
          </CardContent>
        </Card>
      )}

      {/* Refund relation */}
      {order.refundOfOrderSn && (
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <CardDescription>{t('detail.refundOf')}</CardDescription>
              <Link
                href={`/bills/${order.refundOfOrderSn}`}
                className="mt-1 block font-mono text-primary hover:underline"
              >
                {order.refundOfOrderSn}
              </Link>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href={`/bills/${order.refundOfOrderSn}`}>
                {t('detail.viewOriginal')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="gap-2">
          <Printer className="size-4" aria-hidden /> {t('detail.print')}
        </Button>
        <Button variant="outline" className="gap-2 text-danger">
          <XOctagon className="size-4" aria-hidden /> {t('detail.void')}
        </Button>
      </div>

      <p className="text-xs text-foreground-soft">
        {formatDateSGT(order.orderDate, dateLocale)}
      </p>
    </div>
  );
}
