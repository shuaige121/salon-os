'use client';

import { useTranslations } from 'next-intl';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { formatCents, gstFromGrossCents, netFromGrossCents } from '@/lib/money';
import type { CartLineItem, PaymentEntry } from '@/lib/cashier/types';
import type { MockCustomer } from '@/lib/mocks/cashier';

/**
 * Pre-print receipt modal. Mirrors a real thermal-printer layout (40 char
 * width · dashed separators · mono). Print button is wired to window.print()
 * with a dedicated @media print stylesheet on the dialog content so we only
 * render the receipt.
 */
export function ReceiptPreview({
  open,
  onOpenChange,
  locale,
  orderSn,
  storeName,
  createdAt,
  customer,
  cart,
  payments,
  grandTotalCents
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: 'zh-CN' | 'en';
  orderSn: string;
  storeName: string;
  createdAt: string;
  customer: MockCustomer | null;
  cart: CartLineItem[];
  payments: PaymentEntry[];
  grandTotalCents: number;
}) {
  const t = useTranslations('cashier.receipt');
  const gst = gstFromGrossCents(grandTotalCents);
  const net = netFromGrossCents(grandTotalCents);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <article className="space-y-3 rounded-md border border-border bg-surface-elev p-5 font-mono text-xs text-foreground">
          <header className="space-y-1 text-center">
            <p className="font-display text-lg italic text-foreground">{storeName}</p>
            <p className="tabular-nums">{t('orderSn')}: {orderSn}</p>
            <p className="tabular-nums text-muted-foreground">{createdAt}</p>
          </header>

          <Separator />

          {customer && (
            <div className="flex items-center justify-between">
              <span className="uppercase tracking-wide text-muted-foreground">{t('customer')}</span>
              <span>{customer.name}</span>
            </div>
          )}

          <Separator />

          <ul className="space-y-1.5">
            {cart.map((line) => (
              <li key={line.lineId} className="space-y-0.5">
                <div className="flex items-start justify-between gap-4">
                  <span className="flex-1 truncate">
                    {locale === 'en' ? line.service.nameEn : line.service.name}
                  </span>
                  <span className="tabular-nums">
                    {formatCents(line.service.priceCents * line.quantity, locale)}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>× {line.quantity}</span>
                  {line.servingEmployees.length > 0 && (
                    <span>{line.servingEmployees.map((e) => e.name).join(' · ')}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <Separator />

          <dl className="space-y-1 tabular-nums">
            <Row label={t('net')} value={formatCents(net, locale)} />
            <Row label={t('gst')} value={formatCents(gst, locale)} />
            <Row
              label={t('grandTotal')}
              value={formatCents(grandTotalCents, locale)}
              bold
            />
          </dl>

          <Separator />

          <dl className="space-y-1 tabular-nums">
            {payments.map((p, idx) => (
              <Row
                key={idx}
                label={t(`method.${p.method}` as Parameters<typeof t>[0])}
                value={formatCents(p.amountCents, locale)}
              />
            ))}
          </dl>

          <Separator />

          <footer className="text-center text-muted-foreground">
            <p>{t('thanks')}</p>
            <p className="pt-2">Salon OS · {t('gstNote')}</p>
          </footer>
        </article>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('close')}
          </Button>
          <Button onClick={() => window.print()} className="gap-2">
            <Printer className="size-4" /> {t('print')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${bold ? 'font-semibold text-foreground' : ''}`}>
      <dt className="uppercase tracking-wide">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
