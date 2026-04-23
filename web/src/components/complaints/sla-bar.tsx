'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/format';
import type { Complaint } from '@/lib/fixtures/complaints';
import { slaPercent } from '@/lib/fixtures/complaints';

interface SlaBarProps {
  complaint: Complaint;
  locale: string;
  showLabel?: boolean;
}

export function SlaBar({ complaint, locale, showLabel = true }: SlaBarProps) {
  const t = useTranslations('complaints');
  const pct = slaPercent(complaint);
  const breached = complaint.slaBreached;

  return (
    <div className="space-y-1">
      {showLabel && (
        <div className="flex items-center justify-between text-[11px]">
          <span className={cn(
            'font-medium',
            breached ? 'text-danger' : pct >= 80 ? 'text-warn' : 'text-muted-foreground'
          )}>
            {breached ? t('slaBar.breached') : t('slaBar.remaining', {
              deadline: formatDateTime(complaint.slaDeadline, locale)
            })}
          </span>
          <span className="font-mono tabular-nums text-muted-foreground">{pct}%</span>
        </div>
      )}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            breached
              ? 'bg-danger'
              : pct >= 80
                ? 'bg-warn'
                : 'bg-success'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
