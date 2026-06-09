'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { mockScheduleFor, type ClientEmployee } from '@/lib/fixtures/staff';
import { cn } from '@/lib/utils';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
const DAY_KEY: Record<number, string> = {
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
  0: 'sun'
};

export function SchedulePanel({ employee }: { employee: ClientEmployee }) {
  const t = useTranslations('staff.detail.schedule');
  const schedule = useMemo(() => mockScheduleFor(employee), [employee]);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('title')}
      </h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-7">
        {DAY_ORDER.map((dow) => {
          const entry = schedule.find((s) => s.dayOfWeek === dow);
          const off = !entry || entry.startHour === null;
          return (
            <div
              key={dow}
              className={cn(
                'rounded-lg border p-3',
                off
                  ? 'border-dashed border-border bg-surface/30'
                  : 'border-border bg-surface-elev'
              )}
            >
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t(`days.${DAY_KEY[dow]}`)}
              </p>
              {off ? (
                <p className="mt-2 text-sm text-muted-foreground">{t('off')}</p>
              ) : (
                <p className="mt-2 font-mono text-sm tabular-nums">
                  {String(entry.startHour).padStart(2, '0')}:00 ·{' '}
                  {String(entry.endHour).padStart(2, '0')}:00
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
