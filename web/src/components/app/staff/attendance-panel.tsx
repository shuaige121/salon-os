'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { mockAttendance, type ClientEmployee } from '@/lib/fixtures/staff';

export function StaffAttendancePanel({ employee }: { employee: ClientEmployee }) {
  const t = useTranslations('staff.detail.attendance');
  const punches = useMemo(() => mockAttendance(employee, 30), [employee]);

  if (punches.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface/40 p-8 text-center text-sm text-muted-foreground">
        {t('noData')}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('title')}
      </h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('date')}</TableHead>
            <TableHead>{t('clockIn')}</TableHead>
            <TableHead>{t('clockOut')}</TableHead>
            <TableHead className="text-right">{t('confidence')}</TableHead>
            <TableHead>{t('signals')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {punches.map((p) => {
            const signalSummary = [
              p.signals.ip ? 'IP✓' : 'IP✗',
              p.signals.gps ? 'GPS✓' : 'GPS✗',
              p.signals.deviceFp ? 'FP✓' : 'FP✗'
            ].join(' · ');
            return (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-sm">{p.date}</TableCell>
                <TableCell className="font-mono text-sm tabular-nums">
                  {p.clockIn ?? '—'}
                </TableCell>
                <TableCell className="font-mono text-sm tabular-nums">
                  {p.clockOut ?? '—'}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {p.confidence}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {signalSummary}
                    </span>
                    {p.flagged ? (
                      <Badge variant="danger">{t('flagged')}</Badge>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
