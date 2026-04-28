'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Search, User2, UserPlus2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchCashierCustomers } from '@/lib/api/cashier';
import type { CashierCustomer } from '@/lib/cashier/types';
import { formatCents } from '@/lib/money';

/**
 * Customer search + selection panel for the POS side rail.
 *
 * - Debounce on 180 ms (typing speed forgiveness).
 * - Selected state renders a detailed mini-profile (balance / times-card /
 *   last visit / tag chips) — Joe's cashiers need this front-and-centre per
 *   MRRJ-REFERENCE §2.1.
 * - "散客 (walk-in)" shortcut makes customer === null and hides the panel.
 */
export function CustomerSearchPanel({
  locale,
  customer,
  onChange
}: {
  locale: 'zh-CN' | 'en';
  customer: CashierCustomer | null;
  onChange: (next: CashierCustomer | null) => void;
}) {
  const t = useTranslations('cashier.customer');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CashierCustomer[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const id = setTimeout(() => {
      searchCashierCustomers(q)
        .then((rows) => {
          if (!cancelled) setResults(rows);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [query]);

  if (customer) {
    return <SelectedCustomerCard locale={locale} customer={customer} onClear={() => onChange(null)} />;
  }

  return (
    <section className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('title')}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange({
            id: 'walkin',
            name: t('walkin'),
            mobile: '',
            balanceCents: 0,
            timesCardBalance: 0,
            lastVisit: '',
            tags: ['newbie']
          })}
          className="gap-1.5"
        >
          <UserPlus2 className="size-4" /> {t('walkin')}
        </Button>
      </header>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="pl-9"
          inputMode="search"
          autoComplete="off"
        />
      </div>

      {query.trim() && (
        <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-md border border-border bg-card">
          {results.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              {loading ? t('searchPlaceholder') : t('empty')}
            </li>
          ) : (
            results.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent"
                  onClick={() => {
                    onChange(c);
                    setQuery('');
                  }}
                >
                  <span className="flex size-9 items-center justify-center rounded-full bg-accent text-primary">
                    <User2 className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">{c.name}</span>
                    <span className="block truncate text-xs text-muted-foreground tabular-nums">
                      {c.mobile}
                    </span>
                  </span>
                  <span className="text-sm tabular-nums text-foreground-soft">
                    {formatCents(c.balanceCents, locale)}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </section>
  );
}

function SelectedCustomerCard({
  locale,
  customer,
  onClear
}: {
  locale: 'zh-CN' | 'en';
  customer: CashierCustomer;
  onClear: () => void;
}) {
  const t = useTranslations('cashier.customer');
  const tTag = useTranslations('cashier.customer.tag');
  const isWalkin = customer.id === 'walkin';

  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <header className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <User2 className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-medium text-foreground">{customer.name}</p>
            {!isWalkin && customer.mobile && (
              <p className="text-xs tabular-nums text-muted-foreground">{customer.mobile}</p>
            )}
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={onClear} aria-label={t('clear')}>
          <X className="size-4" />
        </Button>
      </header>

      {!isWalkin && (
        <>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="uppercase tracking-wide text-muted-foreground">{t('balance')}</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums text-foreground">
                {formatCents(customer.balanceCents, locale)}
              </dd>
            </div>
            <div>
              <dt className="uppercase tracking-wide text-muted-foreground">{t('timesCard')}</dt>
              <dd className="mt-0.5 font-mono text-sm tabular-nums text-foreground">
                {customer.timesCardBalance} {t('timesUnit')}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="uppercase tracking-wide text-muted-foreground">{t('lastVisit')}</dt>
              <dd className="mt-0.5 text-sm text-foreground-soft">{customer.lastVisit || '—'}</dd>
            </div>
          </dl>
          {customer.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {customer.tags.map((tag) => (
                <Badge
                  key={tag}
                  variant={tag === 'vip' || tag === 'champion' ? 'success' : tag === 'atRisk' ? 'danger' : 'default'}
                >
                  {tTag(tag as Parameters<typeof tTag>[0])}
                </Badge>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
