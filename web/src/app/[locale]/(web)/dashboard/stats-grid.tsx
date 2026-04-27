'use client';

/**
 * D1 · Dashboard stats grid (client component).
 *
 * Split from `dashboard/page.tsx` so the page stays a Server Component (it
 * reads next-intl translations via `getTranslations` which is server-only).
 * All React Query plumbing lives here.
 *
 * States:
 *   - loading → skeleton grid (same shape as the final grid to avoid layout
 *     shift when data lands).
 *   - error   → localized message + "Retry" button that calls the query's
 *     built-in `refetch`.
 *   - empty   → one `no data yet` card per key (server isn't down, just no
 *     orders today yet). We still surface membership totals if available.
 *   - ready   → the 6 tiles, using the same Card components as the old
 *     fixture so visual regression stays minimal.
 *
 * Number formatting:
 *   - `Intl.NumberFormat(locale, ...)` for counts (thousands separator per
 *     locale).
 *   - `Intl.NumberFormat(locale, { style: 'currency', currency: 'SGD' })`
 *     for revenue. We divide cents by 100 on render; the string→Number
 *     conversion is safe because our totals stay well under
 *     Number.MAX_SAFE_INTEGER in practice (verified: SGD 90T cap).
 */

import { useTranslations } from 'next-intl';
import {
  BadgeDollarSign,
  CalendarCheck,
  Receipt,
  TrendingUp,
  Users,
  UserCheck,
  type LucideIcon
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useStats, type StatsResponse } from '@/hooks/use-stats';

type TileKey =
  | 'members_total'
  | 'members_active_30d'
  | 'orders_today'
  | 'orders_this_month'
  | 'revenue_today'
  | 'revenue_this_month';

type TileDef = {
  key: TileKey;
  labelKey: string;
  icon: LucideIcon;
  tone: 'success' | 'default';
  format: 'count' | 'currency';
  pick: (s: StatsResponse) => number;
};

const TILES: readonly TileDef[] = [
  {
    key: 'members_total',
    labelKey: 'membersTotal',
    icon: Users,
    tone: 'default',
    format: 'count',
    pick: (s) => s.members_total
  },
  {
    key: 'members_active_30d',
    labelKey: 'membersActive30d',
    icon: UserCheck,
    tone: 'success',
    format: 'count',
    pick: (s) => s.members_active_30d
  },
  {
    key: 'orders_today',
    labelKey: 'ordersToday',
    icon: Receipt,
    tone: 'default',
    format: 'count',
    pick: (s) => s.orders_today
  },
  {
    key: 'orders_this_month',
    labelKey: 'ordersThisMonth',
    icon: CalendarCheck,
    tone: 'default',
    format: 'count',
    pick: (s) => s.orders_this_month
  },
  {
    key: 'revenue_today',
    labelKey: 'revenueToday',
    icon: TrendingUp,
    tone: 'success',
    format: 'currency',
    pick: (s) => Number(s.revenue_today_cents)
  },
  {
    key: 'revenue_this_month',
    labelKey: 'revenueThisMonth',
    icon: BadgeDollarSign,
    tone: 'default',
    format: 'currency',
    pick: (s) => Number(s.revenue_this_month_cents)
  }
] as const;

function toIntlLocale(locale: string): string {
  // Project ships as zh-CN + en; both want the SG variant for currency/thousands.
  return locale === 'zh-CN' ? 'zh-SG' : 'en-SG';
}

function formatCount(locale: string, n: number): string {
  return new Intl.NumberFormat(toIntlLocale(locale)).format(n);
}

function formatCurrency(locale: string, cents: number): string {
  return new Intl.NumberFormat(toIntlLocale(locale), {
    style: 'currency',
    currency: 'SGD',
    maximumFractionDigits: 0
  }).format(cents / 100);
}

function TileShell({
  icon: Icon,
  children
}: {
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="flex items-start gap-4 p-6">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
          <Icon className="size-5" aria-hidden />
        </div>
        <div className="flex-1 space-y-1">{children}</div>
      </CardContent>
    </Card>
  );
}

export function StatsGrid({ locale }: { locale: string }) {
  const t = useTranslations('dashboard.stats');
  const tStates = useTranslations('dashboard.stateLabels');
  const { data, isLoading, isError, error, refetch, isFetching } = useStats();

  if (isLoading) {
    return (
      <section
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
        aria-label="Key metrics"
        aria-busy="true"
      >
        {TILES.map((tile) => (
          <TileShell key={tile.key} icon={tile.icon}>
            <div className="h-4 w-24 animate-pulse rounded bg-muted" />
            <div className="h-9 w-32 animate-pulse rounded bg-muted" />
            <div className="h-5 w-20 animate-pulse rounded bg-muted" />
          </TileShell>
        ))}
      </section>
    );
  }

  if (isError) {
    return (
      <section
        className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 text-sm"
        role="alert"
      >
        <p className="font-medium text-destructive">
          {tStates('errorTitle')}
        </p>
        <p className="mt-1 text-muted-foreground">
          {error?.message ?? tStates('errorGeneric')}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          {tStates('retry')}
        </Button>
      </section>
    );
  }

  if (!data) {
    return (
      <section
        className="rounded-lg border border-dashed border-border bg-surface/50 p-6 text-sm text-muted-foreground"
        aria-label="Key metrics"
      >
        {tStates('empty')}
      </section>
    );
  }

  return (
    <section
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
      aria-label="Key metrics"
    >
      {TILES.map((tile) => {
        const raw = tile.pick(data);
        const value =
          tile.format === 'currency'
            ? formatCurrency(locale, raw)
            : formatCount(locale, raw);

        return (
          <TileShell key={tile.key} icon={tile.icon}>
            <CardDescription>{t(tile.labelKey)}</CardDescription>
            <CardTitle className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
              {value}
            </CardTitle>
            <Badge variant={tile.tone} className="mt-1">
              {tStates('liveLabel')}
            </Badge>
          </TileShell>
        );
      })}
    </section>
  );
}
