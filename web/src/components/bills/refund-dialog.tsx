'use client';

/**
 * P5-B1 · Refund dialog.
 *
 * Mounted from `bills/[sn]/page.tsx` via `refund-actions.tsx` (client
 * island). Opens as a modal with:
 *
 *   - Reason dropdown (6 canonical options + "other" free-text)
 *   - Amount field (defaults to full refund = original net)
 *   - Optional notes + approver_id
 *   - Submit → POST /api/orders/:sn/refund
 *
 * Submission flow:
 *   1. Client-side validation (amount > 0 && ≤ max, reason ≥ 10 chars).
 *   2. POST via `apiRefundOrder` (lib/api/orders.ts).
 *   3. Success → toast + router.refresh() so the SSR page re-fetches and
 *      shows the refund relation banner.
 *   4. Error → inline banner + toast.error with the mapped i18n copy.
 *
 * Permission gate lives in `refund-actions.tsx` (the parent client
 * component) — this dialog assumes it's only mounted when the caller has
 * `pos.refund`. API still enforces on the server edge regardless.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { RotateCcw } from 'lucide-react';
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
import { ApiError } from '@/lib/api/client';
import { apiRefundOrder, type RefundErrorCode } from '@/lib/api/orders';
import { cn } from '@/lib/utils';

/** Reason keys — must stay 1:1 with `bills.refund.reasonOptions` in i18n. */
const REASON_KEYS = [
  'customer_unhappy',
  'staff_error',
  'duplicate_charge',
  'wrong_service',
  'system_error',
  'other'
] as const;
type ReasonKey = (typeof REASON_KEYS)[number];

interface RefundDialogProps {
  /** Original order SN to refund. */
  sn: string;
  /** Original order net total in cents — refund amount capped at this. */
  maxCents: number;
  /** Short label for the money formatter ($ / S$). Passed in so we don't
   * re-import format util here. */
  currency?: string;
}

function formatMoney(cents: number, currency = 'S$'): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const remainder = abs % 100;
  return `${sign}${currency}${dollars.toLocaleString()}.${String(remainder).padStart(2, '0')}`;
}

export function RefundDialog({ sn, maxCents, currency = 'S$' }: RefundDialogProps) {
  const t = useTranslations('bills.refund');
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [amountStr, setAmountStr] = React.useState('');
  const [reasonKey, setReasonKey] = React.useState<ReasonKey | ''>('');
  const [reasonText, setReasonText] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [approverId, setApproverId] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Reset form on dialog close. Keeps the next open pristine.
  React.useEffect(() => {
    if (!open) {
      setAmountStr('');
      setReasonKey('');
      setReasonText('');
      setNotes('');
      setApproverId('');
      setErrorMsg(null);
      setSubmitting(false);
    }
  }, [open]);

  // Compose the final reason string sent to API. We prefix the dropdown
  // selection label (stable keys) and append free-text notes if any.
  // Server only checks length ≥ 10; we build a safe bounded payload here.
  const composedReason = React.useMemo(() => {
    const parts: string[] = [];
    if (reasonKey) {
      parts.push(`[${reasonKey}]`);
      parts.push(t(`reasonOptions.${reasonKey}`));
    }
    if (reasonText.trim().length > 0) {
      parts.push(reasonText.trim());
    }
    return parts.join(' · ');
  }, [reasonKey, reasonText, t]);

  const amountCents = React.useMemo(() => {
    const n = Number(amountStr);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(n * 100);
  }, [amountStr]);

  const amountValid = amountCents !== null && amountCents <= maxCents;
  const reasonValid = composedReason.length >= 10;
  const canSubmit = amountValid && reasonValid && !submitting;

  const onFillFull = () => {
    setAmountStr((maxCents / 100).toFixed(2));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || amountCents === null) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiRefundOrder(sn, {
        amount_cents: amountCents,
        reason: composedReason,
        approver_id: approverId.trim() || null,
        notes: notes.trim() || null
      });
      toast.success(
        t('successToast', {
          sn: res.refund.sn,
          amount: formatMoney(Math.abs(res.refund.amount_cents), currency)
        })
      );
      setOpen(false);
      // Next/router refresh so the SSR page re-renders with the refund
      // relation banner + updated status. No client-side cache to bust —
      // findOrder is a server fixture today (P5-C3 will wire live data).
      router.refresh();
    } catch (err) {
      // Map server error code to user-facing copy. Fall back to default.
      if (err instanceof ApiError) {
        const body = err.body as { error?: RefundErrorCode; message?: string } | null;
        const code = body?.error;
        const message = body?.message ?? err.message;
        if (code && code !== 'INTERNAL') {
          const copy = t(`errors.${code}`, { status: message, message });
          setErrorMsg(copy);
          toast.error(copy);
        } else {
          const copy = t('errors.default', { message });
          setErrorMsg(copy);
          toast.error(copy);
        }
      } else {
        const copy = t('errors.default', { message: (err as Error).message });
        setErrorMsg(copy);
        toast.error(copy);
      }
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2 text-danger">
          <RotateCcw className="size-4" aria-hidden />
          {t('button')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('dialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('dialogDescription', { sn })}
            </DialogDescription>
          </DialogHeader>

          {/* Amount */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="refund-amount">{t('amountLabel')}</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs text-primary"
                onClick={onFillFull}
              >
                {t('fullRefund')}
              </Button>
            </div>
            <Input
              id="refund-amount"
              type="number"
              step="0.01"
              min="0.01"
              max={(maxCents / 100).toFixed(2)}
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder={(maxCents / 100).toFixed(2)}
              required
            />
            <p className="text-xs text-foreground-soft">
              {t('amountHint', { max: formatMoney(maxCents, currency) })}
            </p>
          </div>

          {/* Reason */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-reason-select">{t('reasonLabel')}</Label>
            <Select value={reasonKey} onValueChange={(v) => setReasonKey(v as ReasonKey)}>
              <SelectTrigger id="refund-reason-select">
                <SelectValue placeholder={t('reasonPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {REASON_KEYS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {t(`reasonOptions.${k}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder={t('notesPlaceholder')}
              className="mt-1"
              rows={2}
              aria-label={t('reasonLabel')}
            />
            <p
              className={cn(
                'text-xs',
                composedReason.length > 0 && !reasonValid
                  ? 'text-danger'
                  : 'text-foreground-soft'
              )}
            >
              {t('notesHint')} ({composedReason.length}/10)
            </p>
          </div>

          {/* Approver */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-approver">{t('approverLabel')}</Label>
            <Input
              id="refund-approver"
              value={approverId}
              onChange={(e) => setApproverId(e.target.value)}
              placeholder={t('approverPlaceholder')}
            />
          </div>

          {/* Notes */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-notes">{t('notesLabel')}</Label>
            <Textarea
              id="refund-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('notesPlaceholder')}
              rows={2}
            />
          </div>

          {errorMsg && (
            <div className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
              {errorMsg}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={submitting}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!canSubmit}
            >
              {submitting ? t('submitting') : t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
