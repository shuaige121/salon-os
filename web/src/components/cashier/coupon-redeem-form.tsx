'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, XCircle, Ticket, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import {
  findCouponByCode,
  isCouponCodeFormat,
  type IssuedCoupon
} from '@/lib/fixtures/cashier/coupons';

interface CouponRedeemFormProps {
  locale: 'zh-CN' | 'en';
  /** Gross order total so we can validate minimum threshold */
  grossCents: number;
  onConfirm: (coupon: IssuedCoupon, discountCents: number) => void;
  onCancel: () => void;
}

type LookupState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'found'; coupon: IssuedCoupon; discountCents: number }
  | { phase: 'error'; message: string };

/**
 * Coupon code entry + look-up form for /cashier/new/coupon-redeem.
 *
 * Input format: CPN-XXXXXX (auto-uppercased, hyphen auto-inserted after CPN).
 * On lookup the fixture is queried; validation covers:
 *   - format correctness
 *   - status: must be 'active'
 *   - threshold: grossCents ≥ threshold_cents
 * Discount computation:
 *   kind=discount → bps: Math.round(grossCents * value / 10000)
 *   kind=voucher  → cents: Math.min(value, grossCents) (can't exceed gross)
 *   kind=project  → 0 discount (free service noted separately)
 */
export function CouponRedeemForm({
  locale,
  grossCents,
  onConfirm,
  onCancel
}: CouponRedeemFormProps) {
  const t = useTranslations('cashier.couponRedeem');
  const [input, setInput] = useState('');
  const [state, setState] = useState<LookupState>({ phase: 'idle' });

  const handleInputChange = (raw: string) => {
    // Auto-uppercase + limit length
    let val = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    // Auto-insert hyphen after CPN if user types CPN then alphanums
    if (val.startsWith('CPN') && val.length > 3 && val[3] !== '-') {
      val = `CPN-${val.slice(3)}`;
    }
    // Max length: CPN-XXXXXX = 10
    if (val.length > 10) val = val.slice(0, 10);
    setInput(val);
    setState({ phase: 'idle' });
  };

  const handleLookup = () => {
    if (!isCouponCodeFormat(input)) {
      setState({ phase: 'error', message: t('error.invalidFormat') });
      return;
    }
    setState({ phase: 'loading' });

    // Simulate async look-up (fixture is sync but we show a brief loading state)
    setTimeout(() => {
      const coupon = findCouponByCode(input);
      if (!coupon) {
        setState({ phase: 'error', message: t('error.notFound') });
        return;
      }
      if (coupon.status === 'redeemed') {
        setState({ phase: 'error', message: t('error.alreadyRedeemed') });
        return;
      }
      if (coupon.status === 'expired') {
        setState({ phase: 'error', message: t('error.expired') });
        return;
      }
      if (grossCents < coupon.threshold_cents) {
        setState({
          phase: 'error',
          message: t('error.belowThreshold', { min: formatCents(coupon.threshold_cents, locale) })
        });
        return;
      }

      const discountCents = computeDiscount(coupon, grossCents);
      setState({ phase: 'found', coupon, discountCents });
    }, 400);
  };

  const canLookup = isCouponCodeFormat(input) && state.phase !== 'loading';

  return (
    <div className="flex flex-col gap-5">
      {/* Header context */}
      <section className="rounded-md border border-border bg-surface p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('orderTotal')}
        </p>
        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
          {formatCents(grossCents, locale)}
        </p>
      </section>

      {/* Code input */}
      <div className="space-y-2">
        <Label htmlFor="coupon-code">{t('field.code')}</Label>
        <div className="flex gap-2">
          <Input
            id="coupon-code"
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="CPN-XXXXXX"
            className="flex-1 font-mono tracking-widest uppercase"
            maxLength={10}
            autoComplete="off"
            autoCapitalize="characters"
            onKeyDown={(e) => { if (e.key === 'Enter') handleLookup(); }}
          />
          <Button
            onClick={handleLookup}
            disabled={!canLookup}
            className="min-h-[44px] min-w-[72px]"
          >
            {state.phase === 'loading'
              ? <Loader2 className="size-4 animate-spin" />
              : t('action.lookup')}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t('field.hint')}</p>
      </div>

      {/* Error state */}
      {state.phase === 'error' && (
        <div className="flex items-start gap-3 rounded-md border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          <XCircle className="mt-0.5 size-4 shrink-0" />
          <p>{state.message}</p>
        </div>
      )}

      {/* Found state */}
      {state.phase === 'found' && (
        <CouponPreview
          locale={locale}
          coupon={state.coupon}
          discountCents={state.discountCents}
          grossCents={grossCents}
          t={t}
          onConfirm={() => onConfirm(state.coupon, state.discountCents)}
          onCancel={onCancel}
        />
      )}

      {/* Cancel when idle/error */}
      {state.phase !== 'found' && (
        <Button variant="outline" onClick={onCancel}>
          {t('action.cancel')}
        </Button>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function CouponPreview({
  locale,
  coupon,
  discountCents,
  grossCents,
  t,
  onConfirm,
  onCancel
}: {
  locale: 'zh-CN' | 'en';
  coupon: IssuedCoupon;
  discountCents: number;
  grossCents: number;
  t: ReturnType<typeof useTranslations<'cashier.couponRedeem'>>;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const netCents = Math.max(0, grossCents - discountCents);
  const kindLabel = coupon.kind === 'discount'
    ? t('kind.discount')
    : coupon.kind === 'voucher'
      ? t('kind.voucher')
      : t('kind.project');

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-success/40 bg-success/5 p-5">
      {/* Found header */}
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground">{coupon.scheme_name}</p>
          <p className="text-sm text-foreground-soft">{coupon.member_name}</p>
        </div>
        <Badge variant="outline" className="shrink-0 gap-1">
          <Ticket className="size-3" />
          {kindLabel}
        </Badge>
      </div>

      {/* Discount preview */}
      <dl className="grid grid-cols-3 gap-3">
        <DlRow
          label={t('preview.discount')}
          value={discountCents > 0 ? `-${formatCents(discountCents, locale)}` : t('preview.freeService')}
          highlight={discountCents > 0}
        />
        <DlRow label={t('preview.netTotal')} value={formatCents(netCents, locale)} />
        <DlRow label={t('preview.validTo')} value={coupon.valid_to} />
      </dl>

      {coupon.kind === 'project' && (
        <p className="rounded-md border border-border bg-surface/60 px-3 py-2 text-xs text-muted-foreground">
          {t('preview.projectNote', { name: coupon.scheme_name })}
        </p>
      )}

      {/* Confirm / cancel */}
      <div className="flex gap-3">
        <Button variant="outline" onClick={onCancel} className="flex-1">
          {t('action.cancel')}
        </Button>
        <Button onClick={onConfirm} className="flex-1">
          {t('action.apply')}
        </Button>
      </div>
    </div>
  );
}

function DlRow({
  label,
  value,
  highlight
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={cn(
        'font-mono text-sm font-semibold tabular-nums',
        highlight ? 'text-danger' : 'text-foreground'
      )}>
        {value}
      </dd>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function computeDiscount(coupon: IssuedCoupon, grossCents: number): number {
  if (coupon.kind === 'discount') {
    // value is bps: 2000 = 80% off → 20% discount; 1000 = 90% off → 10% discount
    return Math.round((grossCents * coupon.value) / 10000);
  }
  if (coupon.kind === 'voucher') {
    // value is cents; cannot exceed gross
    return Math.min(coupon.value, grossCents);
  }
  // project coupon: no monetary discount — free service logged separately
  return 0;
}
