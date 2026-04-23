'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, Clock, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DiscountApplyForm } from '@/components/cashier/discount-apply-form';
import { formatCents } from '@/lib/money';
import {
  MOCK_DISCOUNT_APPROVALS,
  type DiscountApproval,
  type ApprovalRole
} from '@/lib/fixtures/cashier/discount-approvals';
import type { DiscountMode } from '@/lib/fixtures/cashier/discount-approvals';
import { cn } from '@/lib/utils';

/**
 * Client component for apply-discount page.
 *
 * Demo uses a fixed mock gross of $288.00 (28800 cents) to show real routing
 * behaviour across the three approval tiers. In production this would receive
 * the live cart total as a prop/param.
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
  const [pendingApprovals, setPendingApprovals] = useState<DiscountApproval[]>(
    MOCK_DISCOUNT_APPROVALS.filter((a) => a.status === 'pending')
  );

  const handleSubmit = (params: {
    mode: DiscountMode;
    value: number;
    discountCents: number;
    reason: string;
    routedTo: ApprovalRole;
  }) => {
    // Create a mock pending approval
    const newApproval: DiscountApproval = {
      id: `da_new_${Date.now()}`,
      order_sn: `Z${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`,
      requester_staff_id: 'em_001',
      requester_name: 'Demo Staff',
      gross_cents: DEMO_GROSS_CENTS,
      mode: params.mode,
      value: params.value,
      discount_cents: params.discountCents,
      reason: params.reason,
      routed_to: params.routedTo,
      status: 'pending',
      requested_at: new Date().toISOString()
    };
    setPendingApprovals((prev) => [newApproval, ...prev]);
    toast.success(
      t('toast.submitted', {
        role: t(`role.${params.routedTo}` as Parameters<typeof t>[0])
      })
    );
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
            {pendingApprovals.length > 0 && (
              <Badge
                variant="danger"
                className="absolute -right-1 -top-1 size-4 p-0 text-xs"
              >
                {pendingApprovals.length}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      {view === 'form' && (
        <DiscountApplyForm
          locale={locale}
          grossCents={DEMO_GROSS_CENTS}
          onSubmit={handleSubmit}
          onCancel={handleCancel}
        />
      )}

      {view === 'history' && (
        <ApprovalHistoryList locale={locale} t={t} />
      )}
    </div>
  );
}

// ── Approval history list ────────────────────────────────────────────────────

function ApprovalHistoryList({
  locale,
  t
}: {
  locale: 'zh-CN' | 'en';
  t: ReturnType<typeof useTranslations<'cashier.discount'>>;
}) {
  const allApprovals = MOCK_DISCOUNT_APPROVALS;

  if (allApprovals.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        {t('history.empty')}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {allApprovals.map((a) => (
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
  approval: DiscountApproval;
  locale: 'zh-CN' | 'en';
  t: ReturnType<typeof useTranslations<'cashier.discount'>>;
}) {
  const statusColors: Record<string, string> = {
    pending:  'bg-warn/10 text-warn border-warn/30',
    approved: 'bg-success/10 text-success border-success/30',
    rejected: 'bg-danger/10 text-danger border-danger/30'
  };
  const roleColors: Record<ApprovalRole, string> = {
    manager: 'text-info',
    finance: 'text-warn',
    boss: 'text-danger'
  };

  const discountDisplay = approval.mode === 'pct'
    ? `${approval.value}%`
    : formatCents(approval.value, locale);

  return (
    <li className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-muted-foreground">
            {approval.order_sn}
          </p>
          <p className="text-sm font-medium text-foreground">{approval.reason}</p>
        </div>
        <span className={cn(
          'shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium',
          statusColors[approval.status] ?? ''
        )}>
          {t(`history.status.${approval.status}` as Parameters<typeof t>[0])}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-foreground-soft">
        <span>
          {t('history.by', { name: approval.requester_name })}
        </span>
        <span className="font-mono text-danger">
          -{formatCents(approval.discount_cents, locale)} ({discountDisplay})
        </span>
        {approval.routed_to && (
          <span className={roleColors[approval.routed_to]}>
            → {t(`role.${approval.routed_to}` as Parameters<typeof t>[0])}
          </span>
        )}
        {approval.status === 'pending' && (
          <span className="flex items-center gap-1 text-warn">
            <Clock className="size-3" />
            {t('history.waiting')}
          </span>
        )}
        {approval.resolved_by_name && (
          <span className="text-muted-foreground">
            {t('history.resolvedBy', { name: approval.resolved_by_name })}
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
