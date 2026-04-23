'use client';

import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  CheckSquare,
  CreditCard,
  DollarSign,
  FileText,
  PieChart,
  Receipt,
  Store,
  TrendingUp,
  UserCheck,
  Users
} from 'lucide-react';
import { useState } from 'react';
import type { ComponentType } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

type Item = {
  key: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

type Group = {
  groupKey: string;
  items: Item[];
};

const GROUPS: Group[] = [
  {
    groupKey: 'revenue',
    items: [
      { key: 'revenueOverview', href: '/reports/revenue/overview', icon: TrendingUp },
      { key: 'revenueDaily', href: '/reports/revenue/daily', icon: CalendarDays },
      { key: 'revenueMonthly', href: '/reports/revenue/monthly', icon: BarChart3 },
      { key: 'revenueByStore', href: '/reports/revenue/by-store', icon: Store },
      { key: 'revenueByService', href: '/reports/revenue/by-service', icon: Receipt },
      { key: 'revenueByStaff', href: '/reports/revenue/by-staff', icon: Users },
      { key: 'paymentMethods', href: '/reports/revenue/payment-methods', icon: CreditCard },
      { key: 'topup', href: '/reports/revenue/topup', icon: DollarSign }
    ]
  },
  {
    groupKey: 'pnl',
    items: [
      { key: 'pnl', href: '/reports/pnl', icon: BarChart3 },
      { key: 'entityPnl', href: '/reports/pnl/entity', icon: Building2 },
      { key: 'monthlyPnl', href: '/reports/pnl/monthly', icon: CalendarDays },
      { key: 'storePnl', href: '/reports/store-pnl', icon: Store }
    ]
  },
  {
    groupKey: 'customers',
    items: [
      { key: 'rfm', href: '/reports/rfm', icon: PieChart },
      { key: 'customerOverview', href: '/reports/customers/overview', icon: Users },
      { key: 'retention', href: '/reports/customers/retention', icon: UserCheck },
      { key: 'memberBalance', href: '/reports/customers/balance', icon: CreditCard }
    ]
  },
  {
    groupKey: 'staff',
    items: [
      { key: 'commission', href: '/reports/staff/commission', icon: DollarSign },
      { key: 'attendance', href: '/reports/staff/attendance', icon: CalendarDays },
      { key: 'payroll', href: '/reports/staff/payroll', icon: FileText },
      { key: 'performance', href: '/reports/staff/performance', icon: TrendingUp }
    ]
  },
  {
    groupKey: 'compliance',
    items: [
      { key: 'gst', href: '/reports/gst', icon: Receipt },
      { key: 'gstF5', href: '/reports/gst/f5', icon: FileText },
      { key: 'cpf', href: '/reports/compliance/cpf', icon: CheckSquare },
      { key: 'ir8a', href: '/reports/compliance/ir8a', icon: AlertTriangle }
    ]
  }
];

export function ReportsSubmenu() {
  const t = useTranslations('reports.menu');
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <nav
      aria-label="Reports"
      className="flex shrink-0 flex-col gap-3 lg:w-52"
    >
      {GROUPS.map((g) => {
        const isOpen = !collapsed[g.groupKey];
        return (
          <div key={g.groupKey}>
            {/* Group header */}
            <button
              type="button"
              onClick={() => setCollapsed((c) => ({ ...c, [g.groupKey]: !c[g.groupKey] }))}
              className="flex w-full items-center justify-between px-2 py-1 text-xs font-semibold uppercase tracking-widest text-foreground-soft hover:text-foreground"
            >
              {t(`group_${g.groupKey}`)}
              <span aria-hidden className="text-muted">{isOpen ? '▾' : '▸'}</span>
            </button>
            {isOpen && (
              <div className="mt-1 flex flex-row gap-1 overflow-x-auto lg:flex-col lg:gap-0.5 lg:overflow-x-visible">
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'text-foreground-soft hover:bg-accent hover:text-foreground'
                      )}
                    >
                      <Icon className="size-3.5 shrink-0" aria-hidden />
                      <span className="whitespace-nowrap">{t(item.key)}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
