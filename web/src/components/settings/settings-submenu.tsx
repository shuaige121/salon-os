'use client';

import { useTranslations } from 'next-intl';
import {
  Building2, Users, Store, Tag, Layers, CreditCard,
  Clock, Percent, ShieldCheck, Receipt, TrendingUp,
  AlertTriangle, Shield, Building, Palette
} from 'lucide-react';
import type { ComponentType } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

type MenuGroup = {
  groupKey: string;
  items: Array<{
    key: string;
    href: string;
    icon: ComponentType<{ className?: string }>;
  }>;
};

const MENU_GROUPS: MenuGroup[] = [
  {
    groupKey: 'base',
    items: [
      { key: 'stores', href: '/settings/stores', icon: Store },
      { key: 'entities', href: '/settings/entities', icon: Building2 },
      { key: 'brands', href: '/settings/brands', icon: Palette },
      { key: 'users', href: '/settings/users', icon: Users },
      { key: 'departments', href: '/settings/departments', icon: Building }
    ]
  },
  {
    groupKey: 'params',
    items: [
      { key: 'services', href: '/settings/services', icon: Tag },
      { key: 'cardTypes', href: '/settings/card-types', icon: CreditCard },
      { key: 'paymentMethods', href: '/settings/payment-methods', icon: CreditCard },
      { key: 'openingHours', href: '/settings/opening-hours', icon: Clock },
      { key: 'priceStrategy', href: '/settings/price-strategy', icon: TrendingUp },
      { key: 'discountTiers', href: '/settings/discount-tiers', icon: Percent }
    ]
  },
  {
    groupKey: 'compliance',
    items: [
      { key: 'gst', href: '/settings/gst', icon: ShieldCheck },
      { key: 'cpf', href: '/settings/cpf', icon: Receipt },
      { key: 'payroll', href: '/settings/payroll', icon: Layers },
      { key: 'staffCosts', href: '/settings/staff-costs', icon: TrendingUp },
      { key: 'thresholds', href: '/settings/thresholds', icon: AlertTriangle },
      { key: 'costGuard', href: '/settings/cost-guard', icon: Shield }
    ]
  }
];

export function SettingsSubmenu() {
  const t = useTranslations('settings.menu');
  const pathname = usePathname();

  return (
    <nav
      aria-label="Settings"
      className="flex shrink-0 flex-col gap-4 lg:w-52"
    >
      {MENU_GROUPS.map((group) => (
        <div key={group.groupKey}>
          <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t(group.groupKey as Parameters<typeof t>[0])}
          </p>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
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
                  <span className="whitespace-nowrap">
                    {t(item.key as Parameters<typeof t>[0])}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
