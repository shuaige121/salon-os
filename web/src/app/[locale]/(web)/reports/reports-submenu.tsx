'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle, BarChart3, PieChart, Store } from 'lucide-react';
import type { ComponentType } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

type Item = {
  key: 'pnl' | 'rfm' | 'storePnl' | 'audit';
  href: string;
  icon: ComponentType<{ className?: string }>;
};

const ITEMS: Item[] = [
  { key: 'pnl', href: '/reports/pnl', icon: BarChart3 },
  { key: 'rfm', href: '/reports/rfm', icon: PieChart },
  { key: 'storePnl', href: '/reports/store-pnl', icon: Store },
  { key: 'audit', href: '/reports/audit', icon: AlertTriangle }
];

export function ReportsSubmenu() {
  const t = useTranslations('reports.menu');
  const pathname = usePathname();
  return (
    <nav
      aria-label="Reports"
      className="flex shrink-0 gap-2 overflow-x-auto lg:w-52 lg:flex-col lg:gap-1"
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.key}
            href={item.href}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-foreground-soft hover:bg-accent hover:text-foreground'
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="whitespace-nowrap">{t(item.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
