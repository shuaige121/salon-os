'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Percent,
  DollarSign,
  ChevronDown
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import {
  DISCOUNT_MANAGER_THRESHOLD_PCT,
  DISCOUNT_FINANCE_THRESHOLD_PCT,
  DISCOUNT_BOSS_THRESHOLD_PCT,
  DISCOUNT_MAX_CENTS,
  discountApprovalRole
} from '@/lib/fixtures/cashier/settings';
import type { DiscountMode, ApprovalRole } from '@/lib/fixtures/cashier/discount-approvals';

interface DiscountApplyFormProps {
  locale: 'zh-CN' | 'en';
  /** Gross total of the current order (cents) */
  grossCents: number;
  /**
   * Submit the request. Resolves `true` only when the backend POST succeeded —
   * the form flips to its "pending" confirmation only then, so a 404 / network
   * failure no longer shows a fake "submitted" screen (P1-1). Parent surfaces
   * the error toast.
   */
  onSubmit: (params: {
    mode: DiscountMode;
    value: number;
    discountCents: number;
    reason: string;
    routedTo: ApprovalRole;
  }) => Promise<boolean>;
  onCancel: () => void;
}

/**
 * Discount application form for /cashier/new/apply-discount.
 *
 * Two modes:
 *   pct  — percentage discount (0–100). Approval route derived from sys_settings thresholds.
 *   cents — fixed deduction in SGD dollars input → cents. Capped at DISCOUNT_MAX_CENTS.
 *
 * Thresholds read from fixtures/cashier/settings.ts (never hardcoded):
 *   manager: ≥ DISCOUNT_MANAGER_THRESHOLD_PCT (10%)
 *   finance: ≥ DISCOUNT_FINANCE_THRESHOLD_PCT (20%)
 *   boss:    ≥ DISCOUNT_BOSS_THRESHOLD_PCT    (30%)
 */
export function DiscountApplyForm({
  locale,
  grossCents,
  onSubmit,
  onCancel
}: DiscountApplyFormProps) {
  const t = useTranslations('cashier.discount');
  const [mode, setMode] = useState<DiscountMode>('pct');
  const [rawValue, setRawValue] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Derived values
  const numericValue = parseFloat(rawValue) || 0;

  const discountCents = (() => {
    if (mode === 'pct') {
      if (numericValue <= 0 || numericValue > 100) return 0;
      return Math.round((grossCents * numericValue) / 100);
    }
    // cents mode: input is dollars
    const cents = Math.round(numericValue * 100);
    return Math.min(cents, DISCOUNT_MAX_CENTS);
  })();

  const netCents = Math.max(0, grossCents - discountCents);

  const routedTo: ApprovalRole | null = (() => {
    if (discountCents <= 0) return null;
    if (mode === 'pct') return discountApprovalRole(numericValue);
    // cents mode: compute effective pct to decide route
    const effectivePct = grossCents > 0 ? (discountCents / grossCents) * 100 : 0;
    return discountApprovalRole(effectivePct);
  })();

  const isValid = discountCents > 0 && reason.trim().length >= 4 && routedTo !== null;

  const handleSubmit = async () => {
    if (!isValid || !routedTo || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onSubmit({
        mode,
        value: mode === 'pct' ? numericValue : discountCents,
        discountCents,
        reason: reason.trim(),
        routedTo
      });
      // Only show the pending confirmation when the request actually persisted.
      if (ok) setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-border bg-surface p-8 text-center">
        <Clock className="size-12 text-warn" />
        <div className="space-y-1">
          <p className="font-serif text-xl italic text-foreground">
            {t('pending.title')}
          </p>
          <p className="text-sm text-foreground-soft">
            {t('pending.routed', { role: t(`role.${routedTo ?? 'manager'}` as Parameters<typeof t>[0]) })}
          </p>
        </div>
        <div className="grid w-full max-w-xs grid-cols-2 gap-3 rounded-md border border-border bg-surface-elev p-4 text-sm">
          <PendingRow label={t('pending.discount')} value={formatCents(discountCents, locale)} />
          <PendingRow label={t('pending.net')} value={formatCents(netCents, locale)} />
        </div>
        <Badge variant="outline" className="gap-1.5 px-3 py-1">
          <Clock className="size-3.5 text-warn" />
          {t('pending.waiting')}
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Order context */}
      <section className="rounded-md border border-border bg-surface p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('grossLabel')}
        </p>
        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
          {formatCents(grossCents, locale)}
        </p>
      </section>

      {/* Mode toggle */}
      <div className="flex gap-2">
        <ModeButton
          active={mode === 'pct'}
          onClick={() => { setMode('pct'); setRawValue(''); }}
          icon={<Percent className="size-4" />}
          label={t('mode.pct')}
        />
        <ModeButton
          active={mode === 'cents'}
          onClick={() => { setMode('cents'); setRawValue(''); }}
          icon={<DollarSign className="size-4" />}
          label={t('mode.cents')}
        />
      </div>

      {/* Value input */}
      <div className="space-y-2">
        <Label htmlFor="discount-value">
          {mode === 'pct' ? t('field.pctValue') : t('field.centsValue')}
        </Label>
        <div className="relative">
          <Input
            id="discount-value"
            inputMode="decimal"
            placeholder={mode === 'pct' ? '0–100' : '0.00'}
            value={rawValue}
            onChange={(e) => setRawValue(e.target.value)}
            className="tabular-nums"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {mode === 'pct' ? '%' : 'SGD'}
          </span>
        </div>
        {mode === 'cents' && (
          <p className="text-xs text-muted-foreground">
            {t('field.maxCap', { max: formatCents(DISCOUNT_MAX_CENTS, locale) })}
          </p>
        )}
      </div>

      {/* Preview / routing */}
      {discountCents > 0 && (
        <section className="space-y-3 rounded-md border border-border bg-surface-elev p-4">
          <div className="grid grid-cols-2 gap-3">
            <PreviewRow label={t('preview.discount')} value={`-${formatCents(discountCents, locale)}`} danger />
            <PreviewRow label={t('preview.netTotal')} value={formatCents(netCents, locale)} />
          </div>
          {routedTo && (
            <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2">
              <ChevronDown className="size-4 text-warn" />
              <span className="text-sm text-foreground-soft">
                {t('preview.routedTo', { role: t(`role.${routedTo}` as Parameters<typeof t>[0]) })}
              </span>
              <ApprovalBadge role={routedTo} t={t} />
            </div>
          )}
        </section>
      )}

      {/* Threshold guide */}
      <ThresholdGuide
        locale={locale}
        grossCents={grossCents}
        t={t}
      />

      {/* Reason */}
      <div className="space-y-2">
        <Label htmlFor="discount-reason">{t('field.reason')}</Label>
        <Textarea
          id="discount-reason"
          placeholder={t('field.reasonPlaceholder')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="resize-none"
        />
        <p className="text-xs text-muted-foreground">{t('field.reasonHint')}</p>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <Button variant="outline" onClick={onCancel} className="flex-1">
          {t('action.cancel')}
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={!isValid || submitting}
          className="flex-1"
        >
          {t('action.submit')}
        </Button>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ModeButton({
  active,
  onClick,
  icon,
  label
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-1 items-center justify-center gap-2 rounded-md border px-4 py-3 text-sm font-medium transition-colors duration-150',
        'min-h-[44px]',
        active
          ? 'border-primary bg-primary text-primary-fg'
          : 'border-border bg-surface text-foreground-soft hover:border-primary/50 hover:bg-accent'
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function PreviewRow({
  label,
  value,
  danger
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn(
        'font-mono text-base font-semibold tabular-nums',
        danger ? 'text-danger' : 'text-foreground'
      )}>
        {value}
      </p>
    </div>
  );
}

function PendingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-mono text-sm font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

type TFunc = ReturnType<typeof useTranslations<'cashier.discount'>>;

function ApprovalBadge({ role, t }: { role: ApprovalRole; t: TFunc }) {
  const colours: Record<ApprovalRole, string> = {
    manager: 'bg-info/10 text-info border-info/30',
    finance: 'bg-warn/10 text-warn border-warn/30',
    boss: 'bg-danger/10 text-danger border-danger/30'
  };
  return (
    <span className={cn(
      'ml-auto rounded-full border px-2 py-0.5 text-xs font-medium',
      colours[role]
    )}>
      {t(`role.${role}` as Parameters<typeof t>[0])}
    </span>
  );
}

function ThresholdGuide({
  locale,
  grossCents,
  t
}: {
  locale: 'zh-CN' | 'en';
  grossCents: number;
  t: TFunc;
}) {
  const tiers: Array<{ pct: number; role: ApprovalRole }> = [
    { pct: DISCOUNT_MANAGER_THRESHOLD_PCT, role: 'manager' },
    { pct: DISCOUNT_FINANCE_THRESHOLD_PCT, role: 'finance' },
    { pct: DISCOUNT_BOSS_THRESHOLD_PCT,    role: 'boss' }
  ];

  return (
    <section className="rounded-md border border-border bg-surface/50 p-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t('thresholdGuide.title')}
      </p>
      <ul className="flex flex-col gap-1.5">
        {tiers.map(({ pct, role }) => {
          const atCents = Math.round((grossCents * pct) / 100);
          return (
            <li key={role} className="flex items-center justify-between text-xs">
              <span className="text-foreground-soft">
                ≥ {pct}% · {formatCents(atCents, locale)}
              </span>
              {/*
                C8-C: `role` here is the approval *tier label* returned by
                `discountApprovalRole(pct)` — NOT the current user's RBAC
                role. This is pure UI color-coding of the approval chip, so
                literal string compares are correct and intentional.
              */}
              <span className={cn(
                'rounded-full px-2 py-0.5 font-medium',
                role === 'manager' && 'bg-info/10 text-info',
                role === 'finance' && 'bg-warn/10 text-warn',
                role === 'boss'    && 'bg-danger/10 text-danger'
              )}>
                {t(`role.${role}` as Parameters<typeof t>[0])}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
