'use client';

/**
 * P5-B2 · Approval inbox row.
 *
 * Single row in the manager/finance/boss inbox. Renders the request detail
 * (requester, routed_to_role, discount amount, reason, created_at) + an
 * approve/reject action cluster. Reject opens a dialog for the rejection
 * note (optional but encouraged).
 *
 * The row ONLY shows actions when `approval.status === 'pending'` — once
 * decided the row shows decision metadata (approver name, decided_at,
 * rejection_note) and the action buttons disappear.
 */

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, X, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import {
  useApproveApproval,
  useRejectApproval,
  type ApprovalRow as ApprovalRowData,
  type ApprovalRole
} from '@/hooks/use-approvals';
import { toast } from 'sonner';

type TFunc = ReturnType<typeof useTranslations<'approvals'>>;

export function ApprovalRow({
  approval,
  locale,
  t
}: {
  approval: ApprovalRowData;
  locale: 'zh-CN' | 'en';
  t: TFunc;
}) {
  const approve = useApproveApproval();
  const reject = useRejectApproval();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  const roleColors: Record<ApprovalRole, string> = {
    manager: 'text-info bg-info/10 border-info/30',
    finance: 'text-warn bg-warn/10 border-warn/30',
    boss: 'text-danger bg-danger/10 border-danger/30'
  };

  const statusColors: Record<string, string> = {
    pending: 'bg-warn/10 text-warn border-warn/30',
    approved: 'bg-success/10 text-success border-success/30',
    rejected: 'bg-danger/10 text-danger border-danger/30'
  };

  const discountDisplay =
    approval.mode === 'pct' && approval.pct !== null
      ? `${approval.pct}%`
      : formatCents(Number(approval.discount_cents), locale);

  const shortId = `#${approval.id.slice(0, 10)}`;

  const handleApprove = () => {
    approve.mutate(approval.id, {
      onSuccess: () => {
        toast.success(t('toast.approved'));
      },
      onError: (err) => {
        toast.error(t('toast.approveError'), { description: err.message });
      }
    });
  };

  const handleReject = () => {
    reject.mutate(
      {
        id: approval.id,
        rejection_note: rejectNote.trim().length > 0 ? rejectNote.trim() : undefined
      },
      {
        onSuccess: () => {
          setRejectOpen(false);
          setRejectNote('');
          toast.success(t('toast.rejected'));
        },
        onError: (err) => {
          toast.error(t('toast.rejectError'), { description: err.message });
        }
      }
    );
  };

  return (
    <li className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-xs text-muted-foreground">
            {approval.order_id ?? shortId}
            {' · '}
            {new Date(approval.created_at).toLocaleString(
              locale === 'zh-CN' ? 'zh-CN' : 'en-SG'
            )}
          </p>
          <p className="mt-1 text-sm font-medium text-foreground">
            {approval.reason ?? t('noReason')}
          </p>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium',
            statusColors[approval.status] ?? ''
          )}
        >
          {t(`status.${approval.status}` as Parameters<typeof t>[0])}
        </span>
      </div>

      {/* Detail grid */}
      <div className="grid grid-cols-2 gap-3 rounded-md border border-border/60 bg-surface-elev p-3 text-sm sm:grid-cols-4">
        <DetailCell
          label={t('detail.requester')}
          value={approval.requester_name ?? '—'}
        />
        <DetailCell
          label={t('detail.storeId')}
          value={approval.store_id ?? '—'}
          mono
        />
        <DetailCell
          label={t('detail.discount')}
          value={`-${formatCents(Number(approval.discount_cents), locale)} (${discountDisplay})`}
          mono
          tone="danger"
        />
        <DetailCell
          label={t('detail.routedTo')}
          value={t(`role.${approval.routed_to_role}` as Parameters<typeof t>[0])}
          tone={roleColors[approval.routed_to_role]}
        />
      </div>

      {/* Footer — actions when pending, decision metadata when decided */}
      {approval.status === 'pending' ? (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRejectOpen(true)}
            disabled={approve.isPending || reject.isPending}
            className="gap-1.5"
          >
            <X className="size-4" />
            {t('action.reject')}
          </Button>
          <Button
            size="sm"
            onClick={handleApprove}
            disabled={approve.isPending || reject.isPending}
            className="gap-1.5"
          >
            <Check className="size-4" />
            {t('action.approve')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-soft">
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {approval.decided_at
              ? new Date(approval.decided_at).toLocaleString(
                  locale === 'zh-CN' ? 'zh-CN' : 'en-SG'
                )
              : ''}
          </span>
          {approval.approver_name && (
            <span>
              {t('decidedBy', { name: approval.approver_name })}
            </span>
          )}
        </div>
      )}
      {approval.rejection_note && (
        <p className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-xs text-danger">
          {approval.rejection_note}
        </p>
      )}

      {/* Reject dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('rejectDialog.title')}</DialogTitle>
            <DialogDescription>{t('rejectDialog.description')}</DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder={t('rejectDialog.placeholder')}
            rows={3}
            className="resize-none"
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejectOpen(false)}
              disabled={reject.isPending}
            >
              {t('rejectDialog.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={reject.isPending}
            >
              {t('rejectDialog.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function DetailCell({
  label,
  value,
  mono,
  tone
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: string;
}) {
  return (
    <div className="space-y-0.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          'text-xs font-semibold',
          mono && 'font-mono tabular-nums',
          tone
        )}
      >
        {value}
      </p>
    </div>
  );
}
