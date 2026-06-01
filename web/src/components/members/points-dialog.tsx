'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Coins } from 'lucide-react';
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

/**
 * Points adjust dialog (P1-2 · graceful degrade).
 *
 * Pre-P1-2 this faked success with a pure local `setState`. Unlike top-up,
 * there is NO loyalty-points endpoint or column anywhere in the backend
 * (`api/src/lean/routes.ts` / `schema.sql` have no points/loyalty surface),
 * so we must NOT silently fake success and must NOT misuse the card-money
 * endpoint `POST /api/cards/:id/adjust` (that mutates stored value, not
 * points). The form still validates input but the submit shows an explicit
 * "backend not wired yet" toast instead of pretending it persisted — per the
 * audit rule "别静默假成功也别 404 崩".
 */
export function PointsDialog({
  trigger
}: {
  trigger?: React.ReactNode;
}) {
  const t = useTranslations('members');
  const tDlg = useTranslations('members.pointsDialog');
  const tCommon = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const [delta, setDelta] = React.useState('');
  const [reason, setReason] = React.useState('');

  const deltaNum = Number(delta);
  const canSubmit =
    Number.isFinite(deltaNum) && deltaNum !== 0 && reason.trim().length > 0;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    // No points endpoint exists; do not fabricate a success or touch the card
    // ledger. Tell the operator the feature is pending.
    toast.warning(t('noPointsBackend'));
    setOpen(false);
    setDelta('');
    setReason('');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" className="gap-2">
            <Coins className="size-4" />
            {t('adjustPoints')}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tDlg('title')}</DialogTitle>
          <DialogDescription>{t('noPointsBackend')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="points-delta">{tDlg('delta')}</Label>
            <Input
              id="points-delta"
              type="number"
              inputMode="numeric"
              step="1"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              autoFocus
              required
              className="tabular-nums"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="points-reason">{tDlg('reason')}</Label>
            <Textarea
              id="points-reason"
              placeholder={tDlg('placeholder')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tCommon('cancel')}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {tDlg('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
