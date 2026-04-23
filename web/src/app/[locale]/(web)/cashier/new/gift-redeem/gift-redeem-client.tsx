'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, Gift, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GiftRedeemForm } from '@/components/cashier/gift-redeem-form';
import { formatCents } from '@/lib/money';
import type { IssuedGift } from '@/lib/fixtures/cashier/gifts';

/**
 * Client wrapper for gift redeem page.
 *
 * Try these codes:
 *   GFT-A1XK7W  → 精油护理套装 (active, 24 in stock)
 *   GFT-B8NQ2P  → 丝巾礼盒 (active, 15 in stock)
 *   GFT-C5RT9M  → 定制梳子 (active, 48 in stock)
 *   GFT-D3UF6H  → 已核销 (redeemed error)
 *   GFT-E7ZV4J  → 已过期 (expired error)
 *   GFT-F2WM8S  → 丝巾礼盒 for 王美玲 (active)
 */

type PageState =
  | { phase: 'form' }
  | { phase: 'success'; gift: IssuedGift };

export function GiftRedeemClient({
  locale
}: {
  locale: 'zh-CN' | 'en';
}) {
  const t = useTranslations('cashier.giftRedeem');
  const router = useRouter();
  const [state, setState] = useState<PageState>({ phase: 'form' });

  const handleConfirm = (gift: IssuedGift) => {
    setState({ phase: 'success', gift });
    toast.success(t('toast.confirmed', { name: gift.gift_name }));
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
        <GiftRedeemForm
          locale={locale}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}

      {state.phase === 'success' && (
        <SuccessCard
          locale={locale}
          gift={state.gift}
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
  gift,
  t,
  onDone
}: {
  locale: 'zh-CN' | 'en';
  gift: IssuedGift;
  t: ReturnType<typeof useTranslations<'cashier.giftRedeem'>>;
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-lg border border-success/40 bg-success/5 p-6 text-center">
      <CheckCircle2 className="size-14 text-success" />
      <div className="space-y-1">
        <p className="font-serif text-2xl italic text-foreground">
          {t('success.title')}
        </p>
        <p className="text-sm text-foreground-soft">{gift.gift_name}</p>
        <p className="text-xs text-muted-foreground">{gift.member_name}</p>
      </div>

      <dl className="grid w-full grid-cols-2 gap-4">
        <div className="space-y-0.5">
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('success.value')}
          </dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-foreground">
            {formatCents(gift.value_cents, locale)}
          </dd>
        </div>
        <div className="space-y-0.5">
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('success.pointsDeducted')}
          </dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-foreground">
            -{gift.points_cost} pts
          </dd>
        </div>
      </dl>

      <div className="flex items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs text-success">
        <Gift className="size-3.5" />
        {gift.code}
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
  t: ReturnType<typeof useTranslations<'cashier.giftRedeem'>>;
}) {
  const codes = [
    { code: 'GFT-A1XK7W', desc: t('demo.code1') },
    { code: 'GFT-B8NQ2P', desc: t('demo.code2') },
    { code: 'GFT-C5RT9M', desc: t('demo.code3') },
    { code: 'GFT-D3UF6H', desc: t('demo.code4') },
    { code: 'GFT-E7ZV4J', desc: t('demo.code5') }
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
