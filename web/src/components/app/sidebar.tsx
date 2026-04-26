'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, Sparkles, filterNavItemsByRole } from './nav-items';
import { useSession } from '@/hooks/use-session';
import { useTenantSummary } from '@/hooks/use-tenant-summary';

/**
 * Desktop sidebar. Mobile drawer version lives in `mobile-nav.tsx` and reuses
 * this same NAV_ITEMS source + translation keys.
 *
 * P5-A3 · NAV_ITEMS is now filtered by the caller's role via
 * `filterNavItemsByRole()` so staff see 4 items while boss sees the full set
 * (including the newly-added Admin entry). Hydration window (session not yet
 * loaded) renders no items rather than flashing the admin link to a staff
 * user — the sidebar snaps in once the session query resolves.
 *
 * P5-A2 · Footer ("Dan Hana Group · 17 stores") is now driven by the live
 * `/api/tenant/summary` endpoint. The "17" was wrong (real count is 11) and
 * had drifted from actual data. While the query is loading we show the
 * tenant name + a placeholder so the footer never flashes a bogus number.
 */
export function Sidebar({ className }: { className?: string }) {
  const t = useTranslations('nav');
  const tSidebar = useTranslations('sidebar');
  const pathname = usePathname();
  const { session } = useSession();
  const tenantSummary = useTenantSummary();

  // P5-A3 — role-aware filter. `useMemo` keeps the reference stable across
  // re-renders so React doesn't pointlessly re-create <li> keys every tick.
  const visibleItems = useMemo(
    () => filterNavItemsByRole(NAV_ITEMS, session?.role ?? null),
    [session?.role]
  );

  // P5-A2 — compose the footer line from the live summary. Fall back to the
  // tenant name from the translation file when the API response hasn't
  // arrived yet. Both locales define a `storeCount` ICU plural which renders
  // "1 store" / "11 stores" (en) or "11 家门店" (zh-CN).
  const tenantLabel = tenantSummary.data?.tenantName ?? tSidebar('tenantName');
  const storeLabel = tenantSummary.data
    ? tSidebar('storeCount', { count: tenantSummary.data.storeCount })
    : tSidebar('storeCountLoading');
  const footerLine = tSidebar('footerLine', {
    tenant: tenantLabel,
    stores: storeLabel
  });

  return (
    <aside
      className={cn(
        'hidden lg:flex w-60 shrink-0 flex-col border-r border-border bg-surface',
        className
      )}
    >
      <div className="flex items-center gap-2 px-6 py-5">
        <Sparkles className="size-5 text-primary" aria-hidden />
        <span className="font-display text-xl text-foreground">Salon OS</span>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-6">
        <ul className="flex flex-col gap-0.5">
          {visibleItems.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors duration-150',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-foreground-soft hover:bg-accent hover:text-foreground',
                    item.highlight && !active && 'font-medium text-foreground'
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{t(item.key as Parameters<typeof t>[0])}</span>
                  {item.highlight && !active && (
                    <span className="ml-auto text-[10px] uppercase tracking-wide text-primary">
                      ★
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t border-border px-6 py-4 text-xs text-muted-foreground">
        <p>{footerLine}</p>
        <p className="tabular-nums">v0.0.1 · C1 foundation</p>
      </div>
    </aside>
  );
}
