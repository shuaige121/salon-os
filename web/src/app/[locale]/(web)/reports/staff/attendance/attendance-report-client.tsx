'use client';

/**
 * P5-C2 · Staff attendance report — live `/api/reports/staff/attendance`.
 *
 * Swapped from `ATTENDANCE_ROWS` fixture to SWR. See
 * `/staff/attendance/attendance-client.tsx` for the design rationale on
 * the `empty_source` banner (the backing table is a Phase-3 stub).
 */

import useSWR from 'swr';
import { AlertCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';
import {
  getStaffAttendance,
  type AttendanceResponse
} from '@/lib/api/reports';

function mtdStart(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  return `${y}-${m.toString().padStart(2, '0')}-01`;
}

function todaySGT(): string {
  const now = new Date();
  const sgt = new Date(now.getTime() + 8 * 3_600_000);
  const y = sgt.getUTCFullYear();
  const m = (sgt.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = sgt.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AttendanceReportClient({ locale: _locale }: { locale: string }) {
  const from = mtdStart();
  const to = todaySGT();
  const key = `/api/reports/staff/attendance?from=${from}&to=${to}`;

  const { data, error, isLoading } = useSWR<AttendanceResponse>(
    key,
    () => getStaffAttendance({ from, to })
  );

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-foreground-soft">
          Loading...
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="p-6 text-sm text-destructive">
          无法加载考勤报表：{(error as Error).message || '未知错误'}
        </CardContent>
      </Card>
    );
  }

  const rows = data?.rows ?? [];
  const totalDeduction = rows.reduce((s, r) => s + r.deduction_cents, 0);
  const totalLateMinutes = rows.reduce((s, r) => s + r.late_minutes_total, 0);

  return (
    <div className="flex flex-col gap-4">
      {data?.empty_source && (
        <Card className="border-amber-500/40 bg-amber-50 dark:bg-amber-950/30">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="flex-1">
              <p className="font-medium text-amber-900 dark:text-amber-100">
                考勤数据尚未接入
              </p>
              <p className="mt-1 text-amber-800 dark:text-amber-200">
                当前 <code>emp_attendance</code> 表 {from} ~ {to} 时段无记录。
                P5-B4 打卡 ingest 上线后本表将自动填充。
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">
              本月迟到扣款
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums text-danger">
              {formatCents(totalDeduction)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">
              迟到总分钟
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums">
              {formatNumber(totalLateMinutes)} min
            </p>
          </CardContent>
        </Card>
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-foreground-soft">
            本时间段暂无考勤数据
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile */}
          <div className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => (
              <Card key={r.staff_id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{r.staff_name}</p>
                      <p className="text-xs text-foreground-soft">
                        {r.store_name ?? '—'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm tabular-nums">
                        出勤 {r.present_days} 天
                      </p>
                      {r.deduction_cents > 0 && (
                        <p className="font-mono text-sm tabular-nums text-danger">
                          -{formatCents(r.deduction_cents)}
                        </p>
                      )}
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
                    <th className="px-4 py-3 text-right font-medium">迟到分钟</th>
                    <th className="px-4 py-3 text-right font-medium">扣款</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.staff_id}
                      className="border-b border-border/50 hover:bg-accent/40"
                    >
                      <td className="px-4 py-2.5 font-medium">
                        {r.staff_name}
                      </td>
                      <td className="px-4 py-2.5 text-foreground-soft">
                        {r.store_name ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {r.present_days}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {r.late_days}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {r.late_minutes_total}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-2.5 text-right font-mono tabular-nums',
                          r.deduction_cents > 0
                            ? 'text-danger'
                            : 'text-foreground-soft'
                        )}
                      >
                        {r.deduction_cents > 0
                          ? formatCents(r.deduction_cents)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
