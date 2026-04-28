'use client';

/**
 * Left "MENU" column — service picker, editorial column-rule layout.
 * Hairline divider rows; category chips along the top; serif prices.
 */
import { useMemo, useState } from 'react';
import { formatCents } from '@/lib/money';
import { MOCK_SERVICES, type MockServiceItem } from '@/lib/mocks/cashier';
import type { MsgKey } from './_messages';

type Cat = MockServiceItem['category'] | 'all';
const CATS: Cat[] = ['all', 'haircut', 'color', 'perm', 'spa', 'nail', 'other'];
const CAT_KEY: Record<Cat, MsgKey> = {
  all: 'catAll',
  haircut: 'catHaircut',
  color: 'catColor',
  perm: 'catPerm',
  spa: 'catSpa',
  nail: 'catNail',
  other: 'catOther',
};

interface Props {
  locale: 'zh-CN' | 'en';
  m: (k: MsgKey) => string;
  onAdd: (svc: MockServiceItem) => void;
}

export function MenuColumn({ locale, m, onAdd }: Props) {
  const [cat, setCat] = useState<Cat>('all');
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return MOCK_SERVICES.filter((s) => {
      if (cat !== 'all' && s.category !== cat) return false;
      if (!needle) return true;
      return s.name.toLowerCase().includes(needle) || s.nameEn.toLowerCase().includes(needle);
    });
  }, [cat, q]);

  return (
    <section className="flex h-full min-h-0 flex-col">
      {/* Section eyebrow */}
      <div className="mc-anim-fade-up mc-delay-2 flex items-center justify-between pb-3">
        <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)]">
          I. {m('secMenu')}
        </span>
        <span className="mc-mono text-[10px] text-[var(--mc-muted)] mc-tnum">
          {String(filtered.length).padStart(2, '0')} / {String(MOCK_SERVICES.length).padStart(2, '0')}
        </span>
      </div>

      {/* Search — single hairline underline */}
      <div className="mc-anim-fade-up mc-delay-3">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={m('searchSvc')}
          className="mc-input"
        />
      </div>

      {/* Category chips */}
      <div className="mc-anim-fade-up mc-delay-4 mt-4 flex flex-wrap gap-2">
        {CATS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`mc-chip ${cat === c ? 'mc-chip-on' : ''}`}
          >
            {m(CAT_KEY[c])}
          </button>
        ))}
      </div>

      {/* Hairline rule */}
      <div className="mc-rule-h mt-5 origin-left" />

      {/* Service rows */}
      <ul className="mc-scroll mc-anim-fade-up mc-delay-5 mt-1 min-h-0 flex-1 overflow-y-auto">
        {filtered.map((svc, idx) => (
          <li key={svc.id} className="border-b mc-rule">
            <button
              type="button"
              onClick={() => onAdd(svc)}
              className="mc-row group flex w-full items-baseline justify-between gap-4 py-3 text-left"
            >
              <span className="flex items-baseline gap-3">
                <span className="mc-mono w-6 text-[10px] text-[var(--mc-muted)] mc-tnum">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="mc-serif text-[19px] leading-tight tracking-tight">
                  {locale === 'en' ? svc.nameEn : svc.name}
                </span>
              </span>
              <span className="flex items-baseline gap-3">
                <span className="mc-mono text-[10px] text-[var(--mc-muted)] mc-tracked-sm">
                  {svc.durationMin}m
                </span>
                <span className="mc-serif-it text-[20px] mc-tnum">
                  {formatCents(svc.priceCents, locale)}
                </span>
              </span>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="py-10 text-center mc-serif-it text-[var(--mc-muted)] text-[18px]">
            — nothing here —
          </li>
        )}
      </ul>
    </section>
  );
}
