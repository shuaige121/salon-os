'use client';

/**
 * P5-C2 · Live staff attendance board — backed by `/api/reports/staff/attendance`.
 *
 * `emp_attendance` is a Phase-3 stub in the schema; the ingest pipeline
 * (P5-B4) isn't online yet. This client handles the transitional states
 * gracefully:
 *   - `empty_source=true` → render a "data not yet available" banner,
 *     still show every employee with zero counts so the manager can see
 *     who's expected.
 *   - normal mode → late / absent / deduction columns populated from
 *     the live aggregate.
 *
 * Default range: MTD (SGT month start → today).
 */

import useSWR from 'swr';
import { AlertCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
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

export function StaffAttendanceLiveClient() {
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
          无法加载考勤数据：{(error as Error).message || '未知错误'}
        </CardContent>
      </Card>
    );
  }

  const rows = data?.rows ?? [];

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
                WeCom / QR 打卡打通后（P5-B4）本表将自动显示迟到、旷工、扣款。
                当前 <code>emp_attendance</code> 表 {from} ~ {to} 时段无记录。
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-foreground-soft">
            该时间段暂无考勤记录
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">员工</th>
                  <th className="px-4 py-3 font-medium">门店</th>
                  <th className="px-4 py-3 text-right font-medium">出勤天</th>
                  <th className="px-4 py-3 text-right font-medium">迟到天</th>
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
                    <td className="px-4 py-2.5 font-medium">{r.staff_name}</td>
                    <td className="px-4 py-2.5 text-foreground-soft">
                      {r.store_name ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatNumber(r.present_days)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {r.late_days > 0 ? (
                        <Badge variant="outline" className="font-mono">
                          {r.late_days}
                        </Badge>
                      ) : (
                        <span className="text-foreground-soft">0</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatNumber(r.late_minutes_total)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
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
      )}
    </div>
  );
}
