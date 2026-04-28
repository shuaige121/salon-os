'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCents } from '@/lib/money';
import type { CashierServiceItem } from '@/lib/cashier/types';

/**
 * Top-of-cart service picker. Category filter + text filter + price tag + "+".
 * Adding twice increments quantity (handled by parent onAdd).
 */
export function ServicePicker({
  locale,
  services,
  onAdd
}: {
  locale: 'zh-CN' | 'en';
  services: CashierServiceItem[];
  onAdd: (service: CashierServiceItem) => void;
}) {
  const t = useTranslations('cashier.services');
  const tCat = useTranslations('cashier.services.category');
  const [filter, setFilter] = useState<string>('all');
  const [q, setQ] = useState('');

  const categories = useMemo(
    () => Array.from(new Map(services.map((s) => [s.category, s.categoryLabel])).entries()),
    [services]
  );

  const filtered = services.filter((s) => {
    if (filter !== 'all' && s.category !== filter) return false;
    if (!q.trim()) return true;
    const query = q.trim().toLowerCase();
    return s.name.toLowerCase().includes(query) || s.nameEn.toLowerCase().includes(query);
  });

  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">{t('title')}</h3>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
            inputMode="search"
            autoComplete="off"
          />
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <CategoryPill active={filter === 'all'} onClick={() => setFilter('all')}>
          {tCat('all')}
        </CategoryPill>
        {categories.map(([cat, label]) => (
          <CategoryPill key={cat} active={filter === cat} onClick={() => setFilter(cat)}>
            {label || cat}
          </CategoryPill>
        ))}
      </div>

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((service) => (
          <li key={service.id}>
            <button
              type="button"
              onClick={() => onAdd(service)}
              className="group flex w-full items-center justify-between gap-3 rounded-md border border-border bg-surface-elev px-3 py-2.5 text-left transition-[box-shadow,background-color] duration-150 hover:bg-accent hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {locale === 'en' ? service.nameEn : service.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {service.durationMin} min · {service.categoryLabel || service.category}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm tabular-nums text-foreground-soft">
                  {formatCents(service.priceCents, locale)}
                </span>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Plus className="size-4" aria-hidden />
                </span>
              </div>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="col-span-full rounded-md border border-dashed border-border bg-surface/50 py-8 text-center text-sm text-muted-foreground">
            {t('empty')}
          </li>
        )}
      </ul>
    </section>
  );
}

function CategoryPill({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? 'default' : 'outline'}
      size="sm"
      onClick={onClick}
      className="rounded-full"
    >
      {children}
    </Button>
  );
}
