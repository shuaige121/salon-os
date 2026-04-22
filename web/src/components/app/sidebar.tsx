'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { NAV_ITEMS, Sparkles } from './nav-items';

/**
 * Desktop sidebar. Mobile drawer version lives in `mobile-nav.tsx` and reuses
 * this same NAV_ITEMS source + translation keys.
 */
export function Sidebar({ className }: { className?: string }) {
  const t = useTranslations('nav');
  const pathname = usePathname();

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
          {NAV_ITEMS.map((item) => {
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
        <p>Dan Hana Group · 17 stores</p>
        <p className="tabular-nums">v0.0.1 · C1 foundation</p>
      </div>
    </aside>
  );
}
