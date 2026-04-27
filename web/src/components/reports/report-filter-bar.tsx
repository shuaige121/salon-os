'use client';

/**
 * Shared filter bar for all report pages.
 * Provides: time granularity (day/week/month), date range, store selector, entity selector.
 */

import { useTranslations } from 'next-intl';
import { Calendar, Store } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export type Granularity = 'day' | 'week' | 'month';

interface ReportFilterBarProps {
  granularity: Granularity;
  onGranularityChange: (g: Granularity) => void;
  dateFrom?: string;
  dateTo?: string;
  onDateFromChange?: (v: string) => void;
  onDateToChange?: (v: string) => void;
  stores?: Array<{ id: string; name: string }>;
  selectedStore?: string;
  onStoreChange?: (id: string) => void;
  entities?: Array<{ id: string; name: string }>;
  selectedEntity?: string;
  onEntityChange?: (id: string) => void;
  className?: string;
}

const GRAN_LABELS: Record<Granularity, string> = {
  day: '日',
  week: '周',
  month: '月'
};

export function ReportFilterBar({
  granularity,
  onGranularityChange,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  stores,
  selectedStore,
  onStoreChange,
  entities,
  selectedEntity,
  onEntityChange,
  className
}: ReportFilterBarProps) {
  return (
    <div className={cn('flex flex-wrap items-end gap-4', className)}>
      {/* Granularity chips */}
      <div className="space-y-1">
        <Label className="text-xs uppercase tracking-wide">粒度</Label>
        <div className="flex gap-1" role="radiogroup" aria-label="时间粒度">
          {(['day', 'week', 'month'] as Granularity[]).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={granularity === g}
              onClick={() => onGranularityChange(g)}
              className={cn(
                'inline-flex min-w-[3rem] items-center justify-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                granularity === g
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface-elev text-foreground-soft hover:bg-accent'
              )}
            >
              {GRAN_LABELS[g]}
            </button>
          ))}
        </div>
      </div>

      {/* Date range */}
      {onDateFromChange && (
        <div className="space-y-1">
          <Label className="text-xs uppercase tracking-wide">
            <Calendar className="inline size-3 mr-1" aria-hidden />
            起始
          </Label>
          <input
            type="date"
            value={dateFrom ?? ''}
            onChange={(e) => onDateFromChange(e.target.value)}
            className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          />
        </div>
      )}

      {onDateToChange && (
        <div className="space-y-1">
          <Label className="text-xs uppercase tracking-wide">截止</Label>
          <input
            type="date"
            value={dateTo ?? ''}
            onChange={(e) => onDateToChange(e.target.value)}
            className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          />
        </div>
      )}

      {/* Store selector */}
      {stores && onStoreChange && (
        <div className="space-y-1">
          <Label className="text-xs uppercase tracking-wide">
            <Store className="inline size-3 mr-1" aria-hidden />
            门店
          </Label>
          <select
            value={selectedStore ?? ''}
            onChange={(e) => onStoreChange(e.target.value)}
            className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          >
            <option value="">全部门店</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Entity selector */}
      {entities && onEntityChange && (
        <div className="space-y-1">
          <Label className="text-xs uppercase tracking-wide">法人</Label>
          <select
            value={selectedEntity ?? ''}
            onChange={(e) => onEntityChange(e.target.value)}
            className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          >
            <option value="">全部法人</option>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
