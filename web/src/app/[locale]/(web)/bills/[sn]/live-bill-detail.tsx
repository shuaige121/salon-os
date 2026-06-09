'use client';

import useSWR from 'swr';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Link } from '@/i18n/navigation';
import { isLiveMode, swrApi } from '@/lib/api';
import { formatCents } from '@/lib/fixtures/format';

type ApiOrder = {
  id: string;
  member_id: string | null;
  store_id: string | null;
  total_cents: number | string;
  gst_cents: number | string;
  items_json: Array<{ name?: string; qty?: number; unitPriceCents?: number }>;
  payments_json: Array<{ method?: string; amountCents?: number }>;
  created_at: string;
};

const METHOD_LABEL: Record<string, string> = {
  card_balance: '卡金',
  cash: '现金',
  paynow: 'PayNow',
  visa: 'Visa',
  times_card: '次卡',
  voucher: '代金券'
};

/**
 * Renders a live order's receipt (created in the cashier) when it's not in the
 * static fixtures. Keeps the bills list → detail flow working for real orders.
 */
export function LiveBillDetail({ sn }: { sn: string; locale: string }) {
  const t = useTranslations('bills');
  const live = isLiveMode();
  const { data, error, isLoading } = useSWR<{ data: ApiOrder }>(
    live ? `/orders/${encodeURIComponent(sn)}` : null,
    swrApi
  );

  const notFoundCard = (
    <Card>
      <CardContent className="p-6">
        <CardTitle className="text-lg">{t('detail.notFound')}</CardTitle>
        <CardDescription className="mt-2 font-mono text-xs">{sn}</CardDescription>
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
  );

  let inner = notFoundCard;
  if (live && isLoading) {
    inner = (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">…</CardContent>
      </Card>
    );
  } else if (live && !error && data?.data) {
    const o = data.data;
    const items = Array.isArray(o.items_json) ? o.items_json : [];
    const payments = Array.isArray(o.payments_json) ? o.payments_json : [];
    inner = (
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="font-mono text-lg">{o.id}</CardTitle>
              <CardDescription className="mt-1">
                {String(o.created_at).slice(0, 19).replace('T', ' ')}
              </CardDescription>
            </div>
            <Badge variant="success">live</Badge>
          </div>
          <Separator />
          <div className="space-y-1 text-sm">
            {items.map((it, i) => {
              const unit = Math.round(Number(it.unitPriceCents) || 0);
              const qty = Math.max(1, Math.round(Number(it.qty) || 1));
              return (
                <div key={i} className="flex justify-between">
                  <span>
                    {String(it.name ?? '-')} × {qty}
                  </span>
                  <span className="font-mono tabular-nums">{formatCents(unit * qty)}</span>
                </div>
              );
            })}
          </div>
          <Separator />
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">{t('detail.payments')}</span>
            <span className="flex flex-wrap justify-end gap-2">
              {payments.map((p, i) => (
                <span key={i} className="rounded-full border border-border px-2 py-0.5 font-mono text-xs">
                  {(p.method && METHOD_LABEL[p.method]) || p.method} {formatCents(Math.round(Number(p.amountCents) || 0))}
                </span>
              ))}
            </span>
          </div>
          <div className="flex justify-between font-medium">
            <span>{t('detail.total')}</span>
            <span className="font-mono tabular-nums">{formatCents(Number(o.total_cents) || 0)}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('detail.gstIncluded', { amount: formatCents(Number(o.gst_cents) || 0) })}
          </p>
          {o.member_id && (
            <p className="text-xs text-muted-foreground">Member: {o.member_id}</p>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href="/bills" className="inline-flex items-center gap-2">
              <ArrowLeft className="size-4" aria-hidden /> {t('detail.backToList')}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-10">
      <h1 className="font-display text-3xl italic text-foreground">{t('detail.title')}</h1>
      {inner}
    </div>
  );
}
