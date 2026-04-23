'use client';

import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { ATTENDANCE_ROWS } from '@/lib/fixtures/reports/staff-reports';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';

async function fetch() { return ATTENDANCE_ROWS; }

export function AttendanceReportClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('attendance-report', fetch);
  const data = rows ?? ATTENDANCE_ROWS;

  const totalDeduction = data.reduce((s, r) => s + r.deductionCents, 0);
  const totalLateMinutes = data.reduce((s, r) => s + r.lateMinutesTotal, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">本月迟到扣款</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-danger">{formatCents(totalDeduction)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">迟到总分钟</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatNumber(totalLateMinutes)} min</p>
          </CardContent>
        </Card>
      </div>

      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {data.map((r) => (
          <Card key={r.staffId}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{r.staffName}</p>
                  <p className="text-xs text-foreground-soft">{r.storeName}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm tabular-nums">出勤 {r.presentDays}/{r.presentDays + r.absentDays}天</p>
                  {r.deductionCents > 0 && <p className="font-mono text-sm tabular-nums text-danger">-{formatCents(r.deductionCents)}</p>}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">员工</th>
                <th className="px-4 py-3 font-medium">门店</th>
                <th className="px-4 py-3 text-right font-medium">出勤</th>
                <th className="px-4 py-3 text-right font-medium">迟到</th>
                <th className="px-4 py-3 text-right font-medium">旷工</th>
                <th className="px-4 py-3 text-right font-medium">迟到分钟</th>
                <th className="px-4 py-3 text-right font-medium">扣款</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.staffId} className={cn('border-b border-border/50 hover:bg-accent/40', r.absentDays > 0 && 'bg-[color-mix(in_oklch,var(--color-danger)_4%,var(--color-surface-elev))]')}>
                  <td className="px-4 py-2.5 font-medium">{r.staffName}</td>
                  <td className="px-4 py-2.5 text-foreground-soft">{r.storeName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.presentDays}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.lateDays}</td>
                  <td className={cn('px-4 py-2.5 text-right font-mono tabular-nums', r.absentDays > 0 ? 'text-danger font-semibold' : '')}>{r.absentDays}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.lateMinutesTotal}</td>
                  <td className={cn('px-4 py-2.5 text-right font-mono tabular-nums', r.deductionCents > 0 ? 'text-danger' : 'text-foreground-soft')}>{r.deductionCents > 0 ? formatCents(r.deductionCents) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
