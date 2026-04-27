'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, Ticket, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CouponRedeemForm } from '@/components/cashier/coupon-redeem-form';
import { formatCents } from '@/lib/money';
import type { IssuedCoupon } from '@/lib/fixtures/cashier/coupons';

/**
 * Client wrapper for coupon redeem page.
 *
 * Demo uses a fixed mock gross of $128.00 (12800 cents) so the test coupon
 * 'CPN-B7MXNT' ($50 代金券, threshold $100) passes validation.
 *
 * Try these codes:
 *   CPN-A3K9PQ  → 新客 8 折券 (active)
 *   CPN-B7MXNT  → 生日 $50 代金券 (active)
 *   CPN-C2WPRZ  → 免费剪发券 (project, active)
 *   CPN-D8LHQY  → 已核销 (redeemed error)
 *   CPN-E4RTVK  → 已过期 (expired error)
 */
const DEMO_GROSS_CENTS = 12_800;

type PageState =
  | { phase: 'form' }
  | { phase: 'success'; coupon: IssuedCoupon; discountCents: number };

export function CouponRedeemClient({
  locale
}: {
  locale: 'zh-CN' | 'en';
}) {
  const t = useTranslations('cashier.couponRedeem');
  const router = useRouter();
  const [state, setState] = useState<PageState>({ phase: 'form' });

  const handleConfirm = (coupon: IssuedCoupon, discountCents: number) => {
    setState({ phase: 'success', coupon, discountCents });
    toast.success(t('toast.applied', { code: coupon.code }));
  };

  const handleCancel = () => {
    router.back();
  };

  const handleDone = () => {
    router.back();
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Back button */}
      <Button
        variant="ghost"
        size="icon"
        onClick={handleCancel}
        className="self-start size-10"
        aria-label={t('action.back')}
      >
        <ArrowLeft className="size-5" />
      </Button>

      {state.phase === 'form' && (
        <CouponRedeemForm
          locale={locale}
          grossCents={DEMO_GROSS_CENTS}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}

      {state.phase === 'success' && (
        <SuccessCard
          locale={locale}
          coupon={state.coupon}
          discountCents={state.discountCents}
          grossCents={DEMO_GROSS_CENTS}
          t={t}
          onDone={handleDone}
        />
      )}

      {/* Demo hint */}
      <DemoHint t={t} />
    </div>
  );
}

// ── Success card ─────────────────────────────────────────────────────────────

function SuccessCard({
  locale,
  coupon,
  discountCents,
  grossCents,
  t,
  onDone
}: {
  locale: 'zh-CN' | 'en';
  coupon: IssuedCoupon;
  discountCents: number;
  grossCents: number;
  t: ReturnType<typeof useTranslations<'cashier.couponRedeem'>>;
  onDone: () => void;
}) {
  const netCents = Math.max(0, grossCents - discountCents);

  return (
    <div className="flex flex-col items-center gap-5 rounded-lg border border-success/40 bg-success/5 p-6 text-center">
      <CheckCircle2 className="size-14 text-success" />
      <div className="space-y-1">
        <p className="font-serif text-2xl italic text-foreground">
          {t('success.title')}
        </p>
        <p className="text-sm text-foreground-soft">{coupon.scheme_name}</p>
      </div>

      <div className="flex w-full justify-center gap-6">
        <dl className="space-y-0.5 text-left">
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('success.discount')}
          </dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-danger">
            -{formatCents(discountCents, locale)}
          </dd>
        </dl>
        <dl className="space-y-0.5 text-left">
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('success.newTotal')}
          </dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-foreground">
            {formatCents(netCents, locale)}
          </dd>
        </dl>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs text-success">
        <Ticket className="size-3.5" />
        {coupon.code}
      </div>

      <Button onClick={onDone} className="w-full">
        {t('success.done')}
      </Button>
    </div>
  );
}

// ── Demo hint ────────────────────────────────────────────────────────────────

function DemoHint({
  t
}: {
  t: ReturnType<typeof useTranslations<'cashier.couponRedeem'>>;
}) {
  const codes = [
    { code: 'CPN-A3K9PQ', desc: t('demo.code1') },
    { code: 'CPN-B7MXNT', desc: t('demo.code2') },
    { code: 'CPN-C2WPRZ', desc: t('demo.code3') },
    { code: 'CPN-D8LHQY', desc: t('demo.code4') },
    { code: 'CPN-E4RTVK', desc: t('demo.code5') }
  ];

  return (
    <section className="rounded-md border border-border bg-surface/50 p-4">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t('demo.title')}
      </p>
      <ul className="flex flex-col gap-1.5">
        {codes.map(({ code, desc }) => (
          <li key={code} className="flex flex-wrap items-center gap-2 text-xs">
            <code className="rounded border border-border bg-surface-elev px-1.5 py-0.5 font-mono text-foreground">
              {code}
            </code>
            <span className="text-muted-foreground">{desc}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
