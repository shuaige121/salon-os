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

export function PointsDialog({
  memberId,
  onCommit,
  trigger
}: {
  memberId: string;
  onCommit: (delta: number, reason: string) => void;
  trigger?: React.ReactNode;
}) {
  void memberId;
  const t = useTranslations('members');
  const tDlg = useTranslations('members.pointsDialog');
  const tCommon = useTranslations('common');
  const [open, setOpen] = React.useState(false);
  const [delta, setDelta] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const deltaNum = Number(delta);
  const canSubmit = Number.isFinite(deltaNum) && deltaNum !== 0 && reason.trim().length > 0;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    onCommit(Math.round(deltaNum), reason.trim());
    await new Promise((r) => setTimeout(r, 200));
    setSubmitting(false);
    toast.success(tDlg('success'));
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
          <DialogDescription>{tDlg('description')}</DialogDescription>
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
            <Button type="submit" disabled={!canSubmit || submitting}>
              {submitting ? tCommon('loading') : tDlg('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
