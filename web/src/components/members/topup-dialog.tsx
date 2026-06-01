'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { formatMoneyCents } from '@/lib/format';
import { apiFetch, ApiError } from '@/lib/api/client';

/**
 * Top-up dialog (P1-2/P1-3 · live).
 *
 * Pre-P1-2 this was a pure local `setState` optimistic update that never
 * reached the backend (audit: "充值/积分弹窗假成功不落库"). It now POSTs to
 * `POST /api/cards/:id/adjust` — the live card-ledger endpoint — using the
 * member's primary `cardId`. The endpoint records a single signed
 * `amount_cents` against the card and requires a non-empty `reason`; we fold
 * the optional "gift" amount into the credited total and describe it in the
 * reason string. On success the caller's `onDone` refetches the member so the
 * balance + ledger reflect the real row. When the member has no card the
 * trigger is disabled and a toast explains why (audit: "该会员无储值卡").
 */
export function TopupDialog({
  cardId,
  onDone,
  trigger
}: {
  /** Primary member card id; null when the member has no stored-value card. */
  cardId: string | null;
  /** Called after a successful adjust so the page can refetch. */
  onDone?: () => void;
  trigger?: React.ReactNode;
}) {
  const t = useTranslations('members');
  const tDlg = useTranslations('members.topupDialog');
  const tMethods = useTranslations('members.topupDialog.methods');
  const tCommon = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [amount, setAmount] = React.useState('');
  const [gift, setGift] = React.useState('');
  const [method, setMethod] = React.useState('paynow');
  const [note, setNote] = React.useState('');

  const reset = () => {
    setAmount('');
    setGift('');
    setMethod('paynow');
    setNote('');
  };

  const amountNum = Number(amount);
  const giftNum = Number(gift) || 0;
  const canSubmit = Number.isFinite(amountNum) && amountNum > 0;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (!cardId) {
      toast.error(t('noCardTitle'));
      return;
    }
    const amountCents = Math.round(amountNum * 100);
    const giftCents = Math.round(giftNum * 100);
    const creditCents = amountCents + giftCents;
    // The adjust endpoint requires a reason; describe the topup (+ gift) so the
    // ledger row is self-explanatory.
    const reasonParts = [
      `topup ${formatMoneyCents(amountCents)} via ${method}`
    ];
    if (giftCents > 0) reasonParts.push(`gift ${formatMoneyCents(giftCents)}`);
    if (note.trim()) reasonParts.push(note.trim());
    const reason = reasonParts.join(' · ');

    setSubmitting(true);
    try {
      await apiFetch(`/api/cards/${encodeURIComponent(cardId)}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ amount_cents: creditCents, reason })
      });
      toast.success(
        tDlg('success', {
          amount: formatMoneyCents(amountCents),
          gift: formatMoneyCents(giftCents)
        })
      );
      setOpen(false);
      reset();
      onDone?.();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'topup failed';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            className="gap-2"
            disabled={!cardId}
            onClick={(e) => {
              if (!cardId) {
                e.preventDefault();
                toast.error(t('noCardTitle'));
              }
            }}
          >
            <Wallet className="size-4" />
            {t('topup')}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tDlg('title')}</DialogTitle>
          <DialogDescription>{tDlg('description')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="topup-amount">{tDlg('amount')}</Label>
              <Input
                id="topup-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                autoFocus
                className="tabular-nums"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="topup-gift">{tDlg('gift')}</Label>
              <Input
                id="topup-gift"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={gift}
                onChange={(e) => setGift(e.target.value)}
                className="tabular-nums"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{tDlg('paymentMethod')}</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="paynow">{tMethods('paynow')}</SelectItem>
                  <SelectItem value="visa">{tMethods('visa')}</SelectItem>
                  <SelectItem value="cash">{tMethods('cash')}</SelectItem>
                  <SelectItem value="amex">{tMethods('amex')}</SelectItem>
                  <SelectItem value="other">{tMethods('other')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="topup-note">{tDlg('note')}</Label>
              <Textarea
                id="topup-note"
                placeholder={tDlg('placeholder')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tCommon('cancel')}
            </Button>
            <Button type="submit" disabled={!canSubmit || submitting}>
              {submitting ? tCommon('loading') : tDlg('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
