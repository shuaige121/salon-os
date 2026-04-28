'use client';

import { useTranslations } from 'next-intl';
import {
  BadgeDollarSign,
  Coins,
  Gift,
  PercentCircle,
  Ticket,
  Wallet
} from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

type SchemeSlug = 'card-type' | 'times-card' | 'commission' | 'integral' | 'coupon' | 'gift';

/**
 * Sub-navigation bar shared by every `/schemes/*` route. Renders as a
 * horizontal tab strip on desktop and a scrollable row on mobile. Active
 * state is driven by the current locale-aware pathname so the behaviour
 * works identically on /zh-CN/... and /en/...
 */
const TABS: { slug: SchemeSlug; href: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { slug: 'card-type',   href: '/schemes/card-type',   icon: Wallet },
  { slug: 'times-card',  href: '/schemes/times-card',  icon: Ticket },
  { slug: 'commission',  href: '/schemes/commission',  icon: BadgeDollarSign },
  { slug: 'integral',    href: '/schemes/integral',    icon: PercentCircle },
  { slug: 'coupon',      href: '/schemes/coupon',      icon: Coins },
  { slug: 'gift',        href: '/schemes/gift',        icon: Gift }
];

export function SchemesTabs() {
  const pathname = usePathname();
  const t = useTranslations('schemes.tabs');

  return (
    <div className="overflow-x-auto">
      <nav
        aria-label="Schemes sub-navigation"
        className="inline-flex min-w-full gap-1 rounded-md bg-accent/80 p-1"
      >
        {TABS.map(({ slug, href, icon: Icon }) => {
          const active = pathname === href || pathname.endsWith(href);
          return (
            <Link
              key={slug}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium transition-[color,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-surface-elev text-foreground shadow-sm'
                  : 'text-foreground-soft hover:bg-accent hover:text-foreground'
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(slug as Parameters<typeof t>[0])}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
