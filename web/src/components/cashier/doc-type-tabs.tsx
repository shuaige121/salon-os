'use client';

import { useTranslations } from 'next-intl';
import { CreditCard, FilePlus2, Package, ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DocumentKind } from '@/lib/cashier/types';

/**
 * Left-top tab row switching between POS document kinds.
 * Mirror of mrrj's `/admin/bill?type=...`:
 *   consume (消费)  · topup (充值) · open_card (开卡) · times_card_sale (次卡销售)
 */
const KINDS: { value: DocumentKind; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'consume',          icon: ShoppingCart },
  { value: 'topup',            icon: CreditCard },
  { value: 'open_card',        icon: FilePlus2 },
  { value: 'times_card_sale',  icon: Package }
];

export function DocTypeTabs({
  value,
  onChange
}: {
  value: DocumentKind;
  onChange: (next: DocumentKind) => void;
}) {
  const t = useTranslations('cashier.docType');

  return (
    <div
      role="tablist"
      aria-label={t('label')}
      className="flex flex-wrap gap-1 rounded-md bg-accent/80 p-1"
    >
      {KINDS.map(({ value: kind, icon: Icon }) => {
        const active = kind === value;
        return (
          <button
            key={kind}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(kind)}
            className={cn(
              'inline-flex items-center gap-2 rounded-sm px-3 py-1.5 text-sm font-medium transition-[color,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-surface-elev text-foreground shadow-sm'
                : 'text-foreground-soft hover:bg-accent/60 hover:text-foreground'
            )}
          >
            <Icon className="size-4" aria-hidden />
            {t(kind as Parameters<typeof t>[0])}
          </button>
        );
      })}
    </div>
  );
}
