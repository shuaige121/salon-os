'use client';

/**
 * Wave X2 · `<StorePicker />` — top-bar store-scope dropdown.
 *
 * Mounted in `<TopBar />` between the tenant-label badge and the skin-switcher.
 * Visible ONLY when the caller role is `boss` or `finance`; manager/staff have
 * their scope pinned server-side (middleware rejects any cross-store
 * `?storeId=`) so showing them a picker would be misleading. The component
 * also bails out (`return null`) when there is no `StoreScopeProvider` above
 * it — a defensive guard that lets us drop `<StorePicker />` into layouts
 * that don't include the provider (auth / public) without exploding.
 *
 * Items:
 *   [{label: "全部门店", value: null}, ...stores.map(...)]
 *
 * Click a store → `setSelectedStoreId(id)` → cookie updated →
 * `web/src/lib/api/client.ts::apiFetch` picks up the new cookie on the next
 * outbound call. React Query will refetch on the next `invalidate` (callers
 * currently include `storeId` in their query keys; the picker hook forces an
 * invalidation pass via `queryClient.invalidateQueries()` so the existing
 * in-flight cache doesn't stale out).
 *
 * i18n keys:
 *   topbar.store.all         "全部门店" / "All stores"
 *   topbar.store.label       "门店" / "Store"
 *
 * Test id:
 *   data-testid="store-picker-trigger" on the trigger button. Additional
 *   per-item `store-picker-option-<id|all>` lets e2e tests drive selection.
 */

import { useMemo } from 'react';
import { Check, Store as StoreIcon, ChevronDown } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { useStoreScope } from '@/lib/store-scope/context';

/**
 * Local safe-read of the StoreScope context without throwing. `useStoreScope`
 * throws outside a provider (catches wiring bugs); this component wants to be
 * mountable anywhere and silently no-op when the provider is absent.
 */
function useMaybeStoreScope() {
  try {
    return useStoreScope();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (_e: any) {
    return null;
  }
}

export function StorePicker() {
  const ctx = useMaybeStoreScope();
  const locale = useLocale();
  // Translations are optional — like SkinSwitcher, we ship inline fallbacks so
  // the component renders correctly even if the i18n keys haven't been pushed
  // to the messages files yet.
  const t = useTranslations('topbar');
  const queryClient = useQueryClient();

  const safe = (key: string, fallback: string): string => {
    try {
      const v = t(key);
      return v && !v.startsWith('topbar.') ? v : fallback;
    } catch {
      return fallback;
    }
  };

  const labelAll = safe(
    'store.all',
    locale.startsWith('zh') ? '全部门店' : 'All stores'
  );
  const labelStore = safe(
    'store.label',
    locale.startsWith('zh') ? '门店' : 'Store'
  );

  // Gate on provider presence AND role — boss/finance only.
  const role = ctx?.role ?? null;
  const shouldRender = !!ctx && (role === 'boss' || role === 'finance');

  // Stable derived values — hooks must run in the same order every render, so
  // we compute these before the early return.
  const stores = ctx?.stores ?? [];
  const selectedStoreId = ctx?.selectedStoreId ?? null;

  const selectedLabel = useMemo(() => {
    if (!selectedStoreId) return labelAll;
    const match = stores.find((s) => s.id === selectedStoreId);
    // If the cookie carries an id not in the current store list (rare — boss
    // rotating between tenants during dev) we show the id short form so the
    // user can click off. Not worth a network round-trip for a display-only
    // fallback.
    return match?.name ?? selectedStoreId;
  }, [selectedStoreId, stores, labelAll]);

  if (!shouldRender) return null;

  const handlePick = (next: string | null) => {
    ctx!.setSelectedStoreId(next);
    // Invalidate every query so list/detail views refetch with the new
    // `?storeId=` cookie on their next round-trip. Scoping to specific keys
    // would be cleaner but also brittle — new hooks added later would silently
    // stale out without a re-registration. `invalidateQueries()` with no key
    // is the correct sledgehammer for a cross-cutting scope change.
    queryClient.invalidateQueries();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          data-testid="store-picker-trigger"
          aria-label={labelStore}
          className="hidden gap-1.5 sm:inline-flex"
        >
          <StoreIcon className="size-4 opacity-70" aria-hidden />
          <span className="max-w-[9rem] truncate text-sm">{selectedLabel}</span>
          <ChevronDown className="size-3.5 opacity-70" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs">{labelStore}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          data-testid="store-picker-option-all"
          onSelect={() => handlePick(null)}
          className="flex items-center gap-2"
        >
          <span className="flex-1 text-sm">{labelAll}</span>
          {selectedStoreId === null && (
            <Check className="size-4" aria-hidden />
          )}
        </DropdownMenuItem>
        {stores.length > 0 && <DropdownMenuSeparator />}
        {stores.map((s) => {
          const active = s.id === selectedStoreId;
          return (
            <DropdownMenuItem
              key={s.id}
              data-testid={`store-picker-option-${s.id}`}
              onSelect={() => handlePick(s.id)}
              className="flex items-center gap-2"
            >
              <span className="flex-1 truncate text-sm">{s.name}</span>
              {active && <Check className="size-4" aria-hidden />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
