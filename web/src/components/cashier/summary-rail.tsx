'use client';

import { useTranslations } from 'next-intl';
import { formatCents, gstFromGrossCents, netFromGrossCents } from '@/lib/money';

/**
 * Totals card + breakdown (right rail, above the Pay button). MASTER-PLAN §10:
 * GST extracted 9/109 from the tax-inclusive gross.
 */
export function SummaryRail({
  locale,
  subtotalCents
}: {
  locale: 'zh-CN' | 'en';
  subtotalCents: number;
}) {
  const t = useTranslations('cashier.summary');
  const gst = gstFromGrossCents(subtotalCents);
  const net = netFromGrossCents(subtotalCents);

  return (
    <section className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4 text-sm">
      <Row label={t('subtotal')} value={formatCents(subtotalCents, locale)} />
      <Row label={t('net')} value={formatCents(net, locale)} muted />
      <Row label={t('gst')} value={formatCents(gst, locale)} muted />
      <div className="mt-1 flex items-center justify-between border-t border-border pt-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('grandTotal')}
        </span>
        <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
          {formatCents(subtotalCents, locale)}
        </span>
      </div>
    </section>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={muted ? 'text-xs text-muted-foreground' : 'text-foreground-soft'}>
        {label}
      </span>
      <span
        className={
          muted
            ? 'font-mono text-xs tabular-nums text-muted-foreground'
            : 'font-mono text-sm tabular-nums text-foreground'
        }
      >
        {value}
      </span>
    </div>
  );
}
