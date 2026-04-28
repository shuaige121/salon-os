'use client';

/**
 * Center "ORDER" column — cart lines + quiet totals.
 * Editorial: numbered lines, hairline rules, oversized serif grand total.
 */
import { formatCents, gstFromGrossCents, netFromGrossCents } from '@/lib/money';
import type { CartLineItem } from '@/lib/cashier/types';
import type { MsgKey } from './_messages';

interface Props {
  locale: 'zh-CN' | 'en';
  m: (k: MsgKey) => string;
  cart: CartLineItem[];
  subtotalCents: number;
  onSetQty: (lineId: string, qty: number) => void;
  onRemove: (lineId: string) => void;
  onAssign: (lineId: string) => void;
}

export function OrderColumn({ locale, m, cart, subtotalCents, onSetQty, onRemove, onAssign }: Props) {
  const gst = gstFromGrossCents(subtotalCents);
  const net = netFromGrossCents(subtotalCents);

  return (
    <section className="flex h-full min-h-0 flex-col">
      {/* Eyebrow */}
      <div className="mc-anim-fade-up mc-delay-2 flex items-center justify-between pb-3">
        <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)]">
          II. {m('secOrder')}
        </span>
        <span className="mc-mono text-[10px] text-[var(--mc-muted)] mc-tnum">
          {String(cart.length).padStart(2, '0')} {m('pieces')}
        </span>
      </div>

      {/* Editorial headline drop-cap */}
      <div className="mc-anim-mask mb-2">
        <h2 className="mc-serif-it mc-dropcap text-[34px] leading-[0.96] tracking-tight">
          {m('headline')}
        </h2>
        <p className="mc-serif-it mt-1 text-[var(--mc-muted)] text-[15px]">
          {m('subhead')}
        </p>
      </div>

      <div className="mc-rule-h mc-anim-rule-x mc-delay-3 mt-4" />

      {/* Empty / cart */}
      {cart.length === 0 ? (
        <div className="mc-anim-fade-up mc-delay-4 flex flex-1 flex-col items-center justify-center gap-3 py-10">
          <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)]">{m('beginHere')}</span>
          <span className="mc-serif-it text-[26px] text-[var(--mc-ink-2)] text-center max-w-[20rem]">
            {m('beginHelp')}
          </span>
          <span aria-hidden className="mt-4 inline-block h-px w-12 bg-[var(--mc-accent)]" />
        </div>
      ) : (
        <ul className="mc-scroll min-h-0 flex-1 overflow-y-auto">
          {cart.map((line, idx) => {
            const lineTotal = line.service.priceCents * line.quantity;
            return (
              <li key={line.lineId} className="border-b mc-rule mc-anim-fade-up" style={{ animationDelay: `${300 + idx * 60}ms` }}>
                <div className="grid grid-cols-[1.5rem_1fr_auto] gap-x-4 py-4">
                  {/* line no */}
                  <span className="mc-mono pt-1 text-[10px] text-[var(--mc-muted)] mc-tnum">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {/* main */}
                  <div>
                    <div className="mc-serif text-[20px] leading-tight tracking-tight">
                      {locale === 'en' ? line.service.nameEn : line.service.name}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 mc-mono text-[10px] text-[var(--mc-muted)] mc-tracked-sm">
                      <button
                        type="button"
                        onClick={() => onAssign(line.lineId)}
                        className="hover:text-[var(--mc-accent)] transition-colors"
                      >
                        {line.servingEmployees.length > 0
                          ? line.servingEmployees.map((e) => e.name).join(' / ')
                          : `· ${m('assign')} ·`}
                      </button>
                      <span aria-hidden>•</span>
                      <span className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="qty -"
                          onClick={() => onSetQty(line.lineId, line.quantity - 1)}
                          className="px-1 leading-none hover:text-[var(--mc-accent)]"
                        >−</button>
                        <span className="mc-tnum text-[var(--mc-ink)]">{String(line.quantity).padStart(2, '0')}</span>
                        <button
                          type="button"
                          aria-label="qty +"
                          onClick={() => onSetQty(line.lineId, line.quantity + 1)}
                          className="px-1 leading-none hover:text-[var(--mc-accent)]"
                        >+</button>
                      </span>
                      <span aria-hidden>•</span>
                      <button
                        type="button"
                        onClick={() => onRemove(line.lineId)}
                        className="hover:text-[var(--mc-accent)]"
                      >
                        {m('remove')}
                      </button>
                    </div>
                  </div>
                  {/* price */}
                  <div className="text-right">
                    <div className="mc-serif-it text-[24px] mc-tnum">
                      {formatCents(lineTotal, locale)}
                    </div>
                    {line.quantity > 1 && (
                      <div className="mc-mono text-[10px] text-[var(--mc-muted)] mc-tnum">
                        {formatCents(line.service.priceCents, locale)} × {line.quantity}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Totals — only when cart has lines */}
      {cart.length > 0 && (
        <div className="mc-anim-fade-up mc-delay-3 mt-4 border-t-2 border-[var(--mc-ink)] pt-4">
          <div className="grid grid-cols-2 gap-y-1.5 mc-mono text-[11px]">
            <span className="text-[var(--mc-muted)] mc-tracked-sm">{m('net')}</span>
            <span className="text-right text-[var(--mc-ink-2)] mc-tnum">{formatCents(net, locale)}</span>
            <span className="text-[var(--mc-muted)] mc-tracked-sm">{m('gst')}</span>
            <span className="text-right text-[var(--mc-ink-2)] mc-tnum">{formatCents(gst, locale)}</span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-4">
            <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)] pb-2">
              {m('grandTotal')}
            </span>
            <MegaFigure value={formatCents(subtotalCents, locale)} />
          </div>
        </div>
      )}
    </section>
  );
}

/** Render a money string with the cents portion superscripted, editorial-style. */
function MegaFigure({ value }: { value: string }) {
  // Split off trailing ".XX" if present; otherwise render whole.
  const match = /^(.*?)(\.\d{2})$/.exec(value);
  if (!match) return <span className="mc-megafig mc-tnum">{value}</span>;
  return (
    <span className="mc-megafig mc-tnum">
      {match[1]}
      <span className="mc-cents">{match[2]}</span>
    </span>
  );
}
