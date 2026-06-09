'use client';

import {
  BadgeDollarSign,
  CalendarCheck,
  Receipt,
  Store,
  TrendingUp,
  Users,
  type LucideIcon
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import useSWR from 'swr';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { isLiveMode, swrApi } from '@/lib/api';

type Tone = 'success' | 'default';
type Stat = { key: string; value: string; sub: string; icon: LucideIcon; tone: Tone };

const BASE_STATS: Stat[] = [
  { key: 'members', value: '35,172', sub: '+412 last 30d', icon: Users, tone: 'success' },
  { key: 'orders', value: '558,124', sub: '$2.5M recurring', icon: Receipt, tone: 'default' },
  { key: 'cardLiability', value: '$2.5M', sub: '7.4% dormant', icon: BadgeDollarSign, tone: 'default' },
  { key: 'stores', value: '16 / 17', sub: '1 closing', icon: Store, tone: 'default' },
  { key: 'todayRevenue', value: '$38,204', sub: '+12.4% WoW', icon: TrendingUp, tone: 'success' },
  { key: 'activeStaff', value: '284', sub: '38 on leave', icon: CalendarCheck, tone: 'default' }
];

type Overview = {
  revenueCents: number;
  orderCount: number;
  memberCount: number;
  employeeCount: number;
  cardLiabilityCents: number;
};

const money = (cents: number) => '$' + (cents / 100).toLocaleString('en-SG', { maximumFractionDigits: 0 });

export function DashboardStats() {
  const tStats = useTranslations('dashboard.stats');
  const live = isLiveMode();
  const { data } = useSWR<{ data: Overview }>(live ? '/reports/overview' : null, swrApi);
  const ov = data?.data;

  const stats: Stat[] = BASE_STATS.map((s) => {
    if (!ov) return s;
    const liveSub = live ? '· live' : s.sub;
    switch (s.key) {
      case 'members':
        return { ...s, value: ov.memberCount.toLocaleString(), sub: liveSub };
      case 'orders':
        return { ...s, value: ov.orderCount.toLocaleString(), sub: liveSub };
      case 'cardLiability':
        return { ...s, value: money(ov.cardLiabilityCents), sub: liveSub };
      case 'todayRevenue':
        return { ...s, value: money(ov.revenueCents), sub: liveSub };
      case 'activeStaff':
        return { ...s, value: ov.employeeCount.toLocaleString(), sub: liveSub };
      default:
        return s;
    }
  });

  return (
    <section
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
      aria-label="Key metrics"
    >
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card key={stat.key} className="transition-shadow hover:shadow-md">
            <CardContent className="flex items-start gap-4 p-6">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                <Icon className="size-5" aria-hidden />
              </div>
              <div className="flex-1 space-y-1">
                <CardDescription>
                  {tStats(stat.key as Parameters<typeof tStats>[0])}
                </CardDescription>
                <CardTitle className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
                  {stat.value}
                </CardTitle>
                {stat.sub && (
                  <Badge variant={stat.tone} className="mt-1">
                    {stat.sub}
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
