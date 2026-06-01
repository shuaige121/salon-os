'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, Clock, History, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DiscountApplyForm } from '@/components/cashier/discount-apply-form';
import { formatCents } from '@/lib/money';
import type {
  ApprovalRole,
  DiscountMode
} from '@/lib/fixtures/cashier/discount-approvals';
import {
  useApprovals,
  useCreateApproval,
  type ApprovalRow
} from '@/hooks/use-approvals';
import { cn } from '@/lib/utils';

/**
 * P5-B2 · Client component for /cashier/new/apply-discount.
 *
 * Pre-P5-B2 this page stored pending approvals in local React state — the
 * "pending" toast was pure fiction: it never reached an API. This rewrite
 * wires the form to the real `POST /api/discount-approvals` endpoint and
 * the "my requests" history tab to `GET /api/discount-approvals?mine=1`
 * with 5s polling so the cashier sees the approver's decision live.
 *
 * Demo uses a fixed mock gross of $288.00 (28800 cents) to show real routing
 * behaviour across the three approval tiers. In production this would receive
 * the live cart total as a prop/param.
 *
 * Store id: derived from the caller's JWT server-side. The cashier UI does
 * not currently surface a store picker — staff is single-store, manager+ is
 * usually single-store at the terminal. Contract card §(a) accepts NULL
 * store_id as "use JWT scope" so we POST a placeholder `__self__` string
 * and let the server fall back to `user.storeId`.
 */
const DEMO_GROSS_CENTS = 28_800;

export function ApplyDiscountClient({
  locale
}: {
  locale: 'zh-CN' | 'en';
}) {
  const t = useTranslations('cashier.discount');
  const router = useRouter();
  const [view, setView] = useState<'form' | 'history'>('form');
  const [lastSubmitted, setLastSubmitted] = useState<{
    id: string;
    routedTo: ApprovalRole;
  } | null>(null);

  // Live "my requests" — polls every 5s so the decision lands without refresh.
  const myRequests = useApprovals({ mine: true, poll: view === 'history' });

  const create = useCreateApproval();

  const pendingCount =
    myRequests.data?.items.filter((a) => a.status === 'pending').length ?? 0;

  const handleSubmit = async (params: {
    mode: DiscountMode;
    value: number;
    discountCents: number;
    reason: string;
    routedTo: ApprovalRole;
  }): Promise<boolean> => {
    // POST real request. The server recomputes routed_to_role from gross ×
    // pct — we pass routedTo only as UI transparency (tier badge preview).
    // Returns whether the POST succeeded so the form only shows its "pending"
    // confirmation on a real persisted request (P1-1 — no fake success).
    try {
      const res = await create.mutateAsync({
        mode: params.mode,
        value: params.value,
        discount_cents: params.discountCents,
        gross_cents: DEMO_GROSS_CENTS,
        reason: params.reason,
        store_id: '__self__', // server falls back to JWT storeId on empty/placeholder
        order_id: null
      });
      setLastSubmitted({ id: res.id, routedTo: res.routed_to_role });
      toast.success(
        t('toast.submitted', {
          role: t(`role.${res.routed_to_role}` as Parameters<typeof t>[0])
        })
      );
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(t('toast.submitError'), { description: message });
      return false;
    }
  };

  const handleCancel = () => {
    router.back();
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Navigation bar */}
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="size-10 shrink-0"
          aria-label={t('action.back')}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <div className="flex flex-1 gap-2">
          <Button
            variant={view === 'form' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setView('form')}
            className="flex-1"
          >
            {t('tab.apply')}
          </Button>
          <Button
            variant={view === 'history' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setView('history')}
            className="relative flex-1 gap-1"
          >
            <History className="size-4" />
            {t('tab.history')}
            {pendingCount > 0 && (
              <Badge
                variant="danger"
                className="absolute -right-1 -top-1 size-4 p-0 text-xs"
              >
                {pendingCount}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      {view === 'form' && (
        <>
          {lastSubmitted && (
            <PendingBanner
              approvalId={lastSubmitted.id}
              routedTo={lastSubmitted.routedTo}
              t={t}
              locale={locale}
              rows={myRequests.data?.items ?? []}
            />
          )}
          <DiscountApplyForm
            locale={locale}
            grossCents={DEMO_GROSS_CENTS}
            onSubmit={handleSubmit}
            onCancel={handleCancel}
          />
        </>
      )}

      {view === 'history' && (
        <ApprovalHistoryList
          locale={locale}
          t={t}
          isLoading={myRequests.isPending}
          isError={myRequests.isError}
          errorMessage={myRequests.error?.message}
          rows={myRequests.data?.items ?? []}
        />
      )}
    </div>
  );
}

// ── Pending banner (post-submit confirmation) ─────────────────────────────────

type TFunc = ReturnType<typeof useTranslations<'cashier.discount'>>;

function PendingBanner({
  approvalId,
  routedTo,
  t,
  locale,
  rows
}: {
  approvalId: string;
  routedTo: ApprovalRole;
  t: TFunc;
  locale: 'zh-CN' | 'en';
  rows: ApprovalRow[];
}) {
  // Surface the latest status for this approval id — polling will update it.
  const row = rows.find((r) => r.id === approvalId);
  const status = row?.status ?? 'pending';
  const tone =
    status === 'approved'
      ? 'border-success/40 bg-success/5'
      : status === 'rejected'
        ? 'border-danger/40 bg-danger/5'
        : 'border-warn/40 bg-warn/5';

  return (
    <section
      className={cn(
        'flex items-start gap-3 rounded-md border p-4 text-sm',
        tone
      )}
    >
      <Clock className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-1">
        <p className="font-medium">
          {t(`history.status.${status}` as Parameters<typeof t>[0])}
          {' · '}
          <span className="font-mono text-xs">#{approvalId.slice(0, 10)}</span>
        </p>
        <p className="text-xs text-foreground-soft">
          {t('pending.routed', {
            role: t(`role.${routedTo}` as Parameters<typeof t>[0])
          })}
        </p>
        {row && (
          <p className="font-mono text-xs text-foreground-soft">
            -{formatCents(Number(row.discount_cents), locale)}
            {row.rejection_note ? ` · ${row.rejection_note}` : ''}
          </p>
        )}
      </div>
    </section>
  );
}

// ── Approval history list ────────────────────────────────────────────────────

function ApprovalHistoryList({
  locale,
  t,
  isLoading,
  isError,
  errorMessage,
  rows
}: {
  locale: 'zh-CN' | 'en';
  t: TFunc;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  rows: ApprovalRow[];
}) {
  if (isLoading) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        {t('history.loading')}
      </p>
    );
  }
  if (isError) {
    return (
      <div className="flex items-start gap-3 rounded-md border border-danger/40 bg-danger/5 p-4 text-sm text-danger">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">{t('history.errorTitle')}</p>
          <p className="text-xs">{errorMessage ?? t('history.errorGeneric')}</p>
        </div>
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        {t('history.empty')}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((a) => (
        <ApprovalCard key={a.id} approval={a} locale={locale} t={t} />
      ))}
    </ul>
  );
}

function ApprovalCard({
  approval,
  locale,
  t
}: {
  approval: ApprovalRow;
  locale: 'zh-CN' | 'en';
  t: TFunc;
}) {
  const statusColors: Record<string, string> = {
    pending: 'bg-warn/10 text-warn border-warn/30',
    approved: 'bg-success/10 text-success border-success/30',
    rejected: 'bg-danger/10 text-danger border-danger/30'
  };
  const roleColors: Record<ApprovalRole, string> = {
    manager: 'text-info',
    finance: 'text-warn',
    boss: 'text-danger'
  };

  const discountDisplay =
    approval.mode === 'pct' && approval.pct !== null
      ? `${approval.pct}%`
      : formatCents(Number(approval.discount_cents), locale);

  const shortId = `#${approval.id.slice(0, 10)}`;

  return (
    <li className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-muted-foreground">
            {approval.order_id ?? shortId}
          </p>
          <p className="text-sm font-medium text-foreground">
            {approval.reason ?? ''}
          </p>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium',
            statusColors[approval.status] ?? ''
          )}
        >
          {t(`history.status.${approval.status}` as Parameters<typeof t>[0])}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-foreground-soft">
        {approval.requester_name && (
          <span>
            {t('history.by', { name: approval.requester_name })}
          </span>
        )}
        <span className="font-mono text-danger">
          -{formatCents(Number(approval.discount_cents), locale)} (
          {discountDisplay})
        </span>
        <span className={roleColors[approval.routed_to_role]}>
          →{' '}
          {t(
            `role.${approval.routed_to_role}` as Parameters<typeof t>[0]
          )}
        </span>
        {approval.status === 'pending' && (
          <span className="flex items-center gap-1 text-warn">
            <Clock className="size-3" />
            {t('history.waiting')}
          </span>
        )}
        {approval.approver_name && approval.status !== 'pending' && (
          <span className="text-muted-foreground">
            {t('history.resolvedBy', { name: approval.approver_name })}
          </span>
        )}
      </div>

      {approval.rejection_note && (
        <p className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-xs text-danger">
          {approval.rejection_note}
        </p>
      )}
    </li>
  );
}
