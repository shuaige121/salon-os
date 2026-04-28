'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import { MOCK_SERVICES, type MockServiceItem } from '@/lib/mocks/cashier';
import type { IpadPosMessages, IpadPosLocale } from './_messages';

const CATEGORIES: Array<MockServiceItem['category'] | 'all'> = [
  'all', 'haircut', 'color', 'perm', 'spa', 'nail', 'other'
];

/** Category icon map — emoji for zero-import icon set on a staff-facing POS */
const CAT_ICON: Record<string, string> = {
  all: '✦',
  haircut: '✂️',
  color: '🎨',
  perm: '🌀',
  spa: '💆',
  nail: '💅',
  other: '⭐',
};

interface Props {
  locale: IpadPosLocale;
  msg: IpadPosMessages;
  onAdd: (s: MockServiceItem) => void;
}

export function IpadServiceGrid({ locale, msg, onAdd }: Props) {
  const [filter, setFilter] = useState<MockServiceItem['category'] | 'all'>('all');
  const [q, setQ] = useState('');

  const filtered = MOCK_SERVICES.filter((s) => {
    if (filter !== 'all' && s.category !== filter) return false;
    if (!q.trim()) return true;
    const query = q.trim().toLowerCase();
    return s.name.toLowerCase().includes(query) || s.nameEn.toLowerCase().includes(query);
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Category bar — pill buttons, 48px tall, easy to tap */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {CATEGORIES.map((cat) => {
          const active = filter === cat;
          const label = msg.services.category[cat as keyof typeof msg.services.category];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={cn(
                'flex h-12 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-primary text-primary-foreground shadow-md'
                  : 'bg-card text-foreground-soft hover:bg-accent dark:bg-card'
              )}
            >
              <span aria-hidden className="text-base leading-none">{CAT_ICON[cat]}</span>
              {label}
            </button>
          );
        })}
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={msg.services.searchPlaceholder}
          inputMode="search"
          autoComplete="off"
          className="h-11 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring dark:bg-card"
        />
      </div>

      {/* Service tiles — big touch targets, Square-style color-coded tiles */}
      <ul
        className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto pb-2"
        style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}
      >
        {filtered.map((service) => (
          <ServiceTile key={service.id} service={service} locale={locale} onAdd={onAdd} />
        ))}
        {filtered.length === 0 && (
          <li className="col-span-full flex items-center justify-center rounded-2xl border-2 border-dashed border-border py-16 text-sm text-muted-foreground">
            {msg.services.empty}
          </li>
        )}
      </ul>
    </div>
  );
}

const CATEGORY_COLORS: Record<MockServiceItem['category'], string> = {
  haircut: 'from-violet-500 to-purple-600',
  color: 'from-amber-400 to-orange-500',
  perm: 'from-teal-400 to-cyan-600',
  spa: 'from-green-400 to-emerald-600',
  nail: 'from-rose-400 to-pink-600',
  other: 'from-sky-400 to-blue-600',
};

function ServiceTile({
  service,
  locale,
  onAdd,
}: {
  service: MockServiceItem;
  locale: IpadPosLocale;
  onAdd: (s: MockServiceItem) => void;
}) {
  const [pressing, setPressing] = useState(false);

  return (
    <li>
      <button
        type="button"
        onPointerDown={() => setPressing(true)}
        onPointerUp={() => setPressing(false)}
        onPointerLeave={() => setPressing(false)}
        onClick={() => onAdd(service)}
        className={cn(
          'group relative flex h-[120px] w-full flex-col items-start justify-between overflow-hidden rounded-2xl p-3 text-left text-white shadow-md transition-transform duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          `bg-gradient-to-br ${CATEGORY_COLORS[service.category]}`,
          pressing && 'scale-95 brightness-90'
        )}
      >
        {/* Service icon - first char of category */}
        <span className="text-2xl leading-none" aria-hidden>
          {CAT_ICON[service.category]}
        </span>
        <div className="w-full">
          <p className="line-clamp-2 text-sm font-bold leading-tight">
            {locale === 'en' ? service.nameEn : service.name}
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold opacity-90">
            {formatCents(service.priceCents, locale)}
          </p>
        </div>
        {/* Duration badge */}
        <span className="absolute right-2 top-2 rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] font-medium leading-none">
          {service.durationMin}m
        </span>
      </button>
    </li>
  );
}
