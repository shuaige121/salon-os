'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, XCircle, Gift, Loader2, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import {
  findGiftByCode,
  isGiftCodeFormat,
  type IssuedGift
} from '@/lib/fixtures/cashier/gifts';

interface GiftRedeemFormProps {
  locale: 'zh-CN' | 'en';
  onConfirm: (gift: IssuedGift) => void;
  onCancel: () => void;
}

type LookupState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'found'; gift: IssuedGift }
  | { phase: 'error'; message: string };

/**
 * Gift redemption code entry + look-up form for /cashier/new/gift-redeem.
 *
 * Input format: GFT-XXXXXX (auto-uppercased).
 * Validation:
 *   - format correctness (GFT-XXXXXX)
 *   - status: must be 'active'
 *   - stock_remaining > 0
 * Gift redemptions are not monetary discounts — they deduct points and
 * ship a physical item. No cents calculation here; the POS records the
 * redemption event and stock is decremented on confirmation.
 */
export function GiftRedeemForm({
  locale,
  onConfirm,
  onCancel
}: GiftRedeemFormProps) {
  const t = useTranslations('cashier.giftRedeem');
  const [input, setInput] = useState('');
  const [state, setState] = useState<LookupState>({ phase: 'idle' });

  const handleInputChange = (raw: string) => {
    let val = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    // Auto-insert hyphen after GFT if needed
    if (val.startsWith('GFT') && val.length > 3 && val[3] !== '-') {
      val = `GFT-${val.slice(3)}`;
    }
    if (val.length > 10) val = val.slice(0, 10);
    setInput(val);
    setState({ phase: 'idle' });
  };

  const handleLookup = () => {
    if (!isGiftCodeFormat(input)) {
      setState({ phase: 'error', message: t('error.invalidFormat') });
      return;
    }
    setState({ phase: 'loading' });

    setTimeout(() => {
      const gift = findGiftByCode(input);
      if (!gift) {
        setState({ phase: 'error', message: t('error.notFound') });
        return;
      }
      if (gift.status === 'redeemed') {
        setState({ phase: 'error', message: t('error.alreadyRedeemed') });
        return;
      }
      if (gift.status === 'expired') {
        setState({ phase: 'error', message: t('error.expired') });
        return;
      }
      if (gift.stock_remaining <= 0) {
        setState({ phase: 'error', message: t('error.outOfStock') });
        return;
      }
      setState({ phase: 'found', gift });
    }, 400);
  };

  const canLookup = isGiftCodeFormat(input) && state.phase !== 'loading';

  return (
    <div className="flex flex-col gap-5">
      {/* Code input */}
      <div className="space-y-2">
        <Label htmlFor="gift-code">{t('field.code')}</Label>
        <div className="flex gap-2">
          <Input
            id="gift-code"
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="GFT-XXXXXX"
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

      {/* Error */}
      {state.phase === 'error' && (
        <div className="flex items-start gap-3 rounded-md border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          <XCircle className="mt-0.5 size-4 shrink-0" />
          <p>{state.message}</p>
        </div>
      )}

      {/* Found */}
      {state.phase === 'found' && (
        <GiftPreview
          locale={locale}
          gift={state.gift}
          t={t}
          onConfirm={() => onConfirm(state.gift)}
          onCancel={onCancel}
        />
      )}

      {/* Cancel when not found */}
      {state.phase !== 'found' && (
        <Button variant="outline" onClick={onCancel}>
          {t('action.cancel')}
        </Button>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function GiftPreview({
  locale,
  gift,
  t,
  onConfirm,
  onCancel
}: {
  locale: 'zh-CN' | 'en';
  gift: IssuedGift;
  t: ReturnType<typeof useTranslations<'cashier.giftRedeem'>>;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-success/40 bg-success/5 p-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground">{gift.gift_name}</p>
          <p className="text-sm text-foreground-soft">{gift.member_name}</p>
        </div>
        <Badge variant="outline" className="shrink-0 gap-1">
          <Gift className="size-3" />
          {t('badge.gift')}
        </Badge>
      </div>

      {/* Details grid */}
      <dl className="grid grid-cols-2 gap-3">
        <DlRow label={t('preview.value')} value={formatCents(gift.value_cents, locale)} />
        <DlRow label={t('preview.points')} value={`${gift.points_cost} pts`} />
        <DlRow label={t('preview.stock')} value={`${gift.stock_remaining}`} />
        <DlRow label={t('preview.validTo')} value={gift.valid_to} />
      </dl>

      {/* Stock warning if low */}
      {gift.stock_remaining <= 3 && (
        <div className="flex items-center gap-2 rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-warn">
          <Package className="size-3.5 shrink-0" />
          {t('preview.stockLow', { n: gift.stock_remaining })}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <Button variant="outline" onClick={onCancel} className="flex-1">
          {t('action.cancel')}
        </Button>
        <Button onClick={onConfirm} className="flex-1">
          {t('action.confirm')}
        </Button>
      </div>
    </div>
  );
}

function DlRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
