/**
 * KPI summary card — used across all report pages.
 */

import { type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  trend?: number; // positive = green, negative = red
  icon?: LucideIcon;
  className?: string;
}

export function KpiCard({ label, value, sub, trend, icon: Icon, className }: KpiCardProps) {
  const trendColor = trend === undefined ? '' : trend >= 0 ? 'text-success' : 'text-danger';
  const trendPrefix = trend === undefined ? '' : trend >= 0 ? '+' : '';

  return (
    <Card className={cn('', className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-foreground-soft">
              {label}
            </p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {value}
            </p>
            {(sub || trend !== undefined) && (
              <p className="text-xs text-foreground-soft">
                {trend !== undefined && (
                  <span className={cn('font-medium', trendColor)}>
                    {trendPrefix}{trend}%{' '}
                  </span>
                )}
                {sub}
              </p>
            )}
          </div>
          {Icon && (
            <div className="rounded-lg bg-accent p-2.5">
              <Icon className="size-5 text-primary" aria-hidden />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
