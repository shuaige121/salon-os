'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Banknote, CreditCard, QrCode, Ticket, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { formatCents, parseDollarsToCents } from '@/lib/money';
import type { PaymentEntry, PaymentMethod } from '@/lib/cashier/types';

/**
 * Multi-method payment dialog · supports split tender (MRRJ-REFERENCE §2.4).
 * Each method has its own tab, but entries stack so you can pay e.g. $40 卡金
 * + $60 cash + $0 PayNow. "Confirm" disabled until Σ entries >= grand total.
 */
const METHOD_ICONS: Record<PaymentMethod, React.ComponentType<{ className?: string }>> = {
  card_balance: Wallet,
  cash: Banknote,
  paynow: QrCode,
  visa: CreditCard,
  times_card: Ticket,
  voucher: Ticket
};

const DEFAULT_ORDER: PaymentMethod[] = [
  'card_balance',
  'cash',
  'paynow',
  'visa',
  'times_card',
  'voucher'
];

export function PaymentDialog({
  locale,
  open,
  onOpenChange,
  grandTotalCents,
  memberBalanceCents,
  timesCardBalance,
  onConfirm
}: {
  locale: 'zh-CN' | 'en';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grandTotalCents: number;
  memberBalanceCents: number;
  timesCardBalance: number;
  onConfirm: (entries: PaymentEntry[]) => void;
}) {
  const t = useTranslations('cashier.payment');
  const [method, setMethod] = useState<PaymentMethod>('card_balance');
  const [draft, setDraft] = useState<string>('');
  const [entries, setEntries] = useState<PaymentEntry[]>([]);

  useEffect(() => {
    if (open) {
      setEntries([]);
      setDraft('');
      setMethod('card_balance');
    }
  }, [open]);

  const paidCents = entries.reduce((sum, e) => sum + e.amountCents, 0);
  const remainingCents = Math.max(0, grandTotalCents - paidCents);
  const changeCents = Math.max(0, paidCents - grandTotalCents);

  // Smart default: prefill to remaining balance on tab change
  useEffect(() => {
    setDraft((remainingCents / 100).toFixed(2));
  }, [method, remainingCents]);

  const methods = useMemo<{ key: PaymentMethod; disabled?: boolean; note?: string }[]>(
    () => [
      {
        key: 'card_balance',
        disabled: memberBalanceCents <= 0,
        note: t('cardBalanceNote', { balance: formatCents(memberBalanceCents, locale) })
      },
      { key: 'cash' },
      { key: 'paynow' },
      { key: 'visa' },
      {
        key: 'times_card',
        disabled: timesCardBalance <= 0,
        note: t('timesCardNote', { n: timesCardBalance })
      },
      { key: 'voucher' }
    ],
    [memberBalanceCents, timesCardBalance, t, locale]
  );

  const addEntry = () => {
    let cents = parseDollarsToCents(draft);
    if (cents <= 0) return;
    if (method === 'card_balance') {
      // Can't draw more stored value than the member has → no negative balance.
      const usedBalance = entries
        .filter((e) => e.method === 'card_balance')
        .reduce((s, e) => s + e.amountCents, 0);
      cents = Math.min(cents, memberBalanceCents - usedBalance);
    }
    if (method !== 'cash') {
      // Only cash gives change; non-cash tenders can't exceed what's owed.
      cents = Math.min(cents, remainingCents);
    }
    if (cents <= 0) return;
    setEntries((curr) => [...curr, { method, amountCents: cents }]);
  };

  const removeEntry = (idx: number) =>
    setEntries((curr) => curr.filter((_, i) => i !== idx));

  const canConfirm = paidCents >= grandTotalCents && entries.length > 0 && grandTotalCents > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-3 rounded-md border border-border bg-surface p-4 text-sm">
          <Summary label={t('total')} value={formatCents(grandTotalCents, locale)} tone="total" />
          <Summary label={t('paid')} value={formatCents(paidCents, locale)} />
          <Summary
            label={t('remaining')}
            value={formatCents(remainingCents, locale)}
            tone={remainingCents > 0 ? 'warn' : 'ok'}
          />
        </div>

        {changeCents > 0 && (
          <p className="text-right text-sm text-success">
            {t('change')}:{' '}
            <span className="font-mono tabular-nums">{formatCents(changeCents, locale)}</span>
          </p>
        )}

        <Tabs value={method} onValueChange={(v) => setMethod(v as PaymentMethod)} className="w-full">
          <TabsList className="h-auto flex-wrap gap-1">
            {DEFAULT_ORDER.map((m) => {
              const meta = methods.find((x) => x.key === m);
              const Icon = METHOD_ICONS[m];
              return (
                <TabsTrigger
                  key={m}
                  value={m}
                  disabled={meta?.disabled}
                  className="gap-1.5"
                >
                  <Icon className="size-3.5" />
                  {t(`method.${m}` as Parameters<typeof t>[0])}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {DEFAULT_ORDER.map((m) => {
            const meta = methods.find((x) => x.key === m);
            return (
              <TabsContent key={m} value={m} className="space-y-3">
                {meta?.note && <p className="text-xs text-muted-foreground">{meta.note}</p>}
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor={`pay-amount-${m}`}>{t('amount')}</Label>
                    <Input
                      id={`pay-amount-${m}`}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      inputMode="decimal"
                      placeholder="0.00"
                      className="tabular-nums"
                    />
                  </div>
                  <Button onClick={addEntry} disabled={parseDollarsToCents(draft) <= 0}>
                    {t('addEntry')}
                  </Button>
                </div>
              </TabsContent>
            );
          })}
        </Tabs>

        {entries.length > 0 && (
          <ul className="flex flex-col gap-2">
            {entries.map((entry, idx) => {
              const Icon = METHOD_ICONS[entry.method];
              return (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-sm">
                    <Icon className="size-4 text-primary" />
                    {t(`method.${entry.method}` as Parameters<typeof t>[0])}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-sm tabular-nums text-foreground">
                      {formatCents(entry.amountCents, locale)}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeEntry(idx)}
                      aria-label={t('removeEntry')}
                      className="size-7"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button
            onClick={() => onConfirm(entries)}
            disabled={!canConfirm}
          >
            {t('confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Summary({
  label,
  value,
  tone = 'default'
}: {
  label: string;
  value: string;
  tone?: 'default' | 'total' | 'ok' | 'warn';
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          'truncate font-mono text-base font-semibold tabular-nums',
          tone === 'total' && 'text-foreground',
          tone === 'ok' && 'text-success',
          tone === 'warn' && 'text-danger',
          tone === 'default' && 'text-foreground-soft'
        )}
      >
        {value}
      </p>
    </div>
  );
}
