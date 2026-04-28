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

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import {
  getAttendanceAnomalies,
  getStaffAttendance,
  resolveAttendanceAnomaly,
  type AttendanceAnomaliesResponse,
  type AttendanceAnomalyRow,
  type AttendanceResponse
} from '@/lib/api/reports';

function formatNumber(value: number, locale = 'en-SG') {
  return new Intl.NumberFormat(locale).format(value);
}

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
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const { data, error, isLoading } = useSWR<AttendanceResponse>(
    key,
    () => getStaffAttendance({ from, to })
  );
  const {
    data: anomalyData,
    error: anomalyError,
    isLoading: anomalyLoading,
    mutate: mutateAnomalies
  } = useSWR<AttendanceAnomaliesResponse>(
    '/api/attendance/anomalies?open=1',
    () => getAttendanceAnomalies({ open: true })
  );

  const anomalies = anomalyData?.anomalies ?? [];

  async function markReviewed(row: AttendanceAnomalyRow) {
    setResolvingId(row.id);
    try {
      await resolveAttendanceAnomaly(row.id);
      await mutateAnomalies();
    } finally {
      setResolvingId(null);
    }
  }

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
      <AttendanceAnomalyPanel
        rows={anomalies}
        isLoading={anomalyLoading}
        error={anomalyError as Error | undefined}
        resolvingId={resolvingId}
        onResolve={markReviewed}
      />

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

function AttendanceAnomalyPanel({
  rows,
  isLoading,
  error,
  resolvingId,
  onResolve
}: {
  rows: AttendanceAnomalyRow[];
  isLoading: boolean;
  error?: Error;
  resolvingId: string | null;
  onResolve: (row: AttendanceAnomalyRow) => void | Promise<void>;
}) {
  const highCount = useMemo(
    () => rows.filter((row) => row.severity === 'high').length,
    [rows]
  );

  return (
    <Card className={cn(highCount > 0 && 'border-destructive/40 bg-destructive/5')}>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="size-4 text-destructive" />
            打卡异常核查
          </CardTitle>
          <CardDescription>
            QR 打卡后自动记录设备、IP、GPS、浏览器信号；和平时不一致的记录会在这里高亮。
          </CardDescription>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Badge variant="outline">待核查 {rows.length}</Badge>
          {highCount > 0 ? <Badge variant="danger">高风险 {highCount}</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="px-6 py-8 text-center text-sm text-foreground-soft">
            Loading...
          </div>
        ) : error ? (
          <div className="px-6 py-5 text-sm text-destructive">
            无法加载异常打卡：{error.message || '未知错误'}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex items-center gap-2 px-6 py-5 text-sm text-foreground-soft">
            <CheckCircle2 className="size-4 text-success" />
            当前没有待核查的异常打卡。
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-y border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">时间</th>
                  <th className="px-4 py-3 font-medium">员工</th>
                  <th className="px-4 py-3 font-medium">店</th>
                  <th className="px-4 py-3 font-medium">异常</th>
                  <th className="px-4 py-3 font-medium">信号</th>
                  <th className="px-4 py-3 text-right font-medium">置信度</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      'border-b border-border/50 hover:bg-accent/40',
                      row.severity === 'high' && 'bg-destructive/10',
                      row.severity === 'medium' && 'bg-amber-50 dark:bg-amber-950/20'
                    )}
                  >
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {formatDateTime(row.event_at ?? row.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">
                          {row.staff_name ?? row.staff_id}
                        </span>
                        <span className="font-mono text-xs text-foreground-soft">
                          {row.staff_id}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground-soft">
                      {row.store_name ?? row.store_id}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={severityVariant(row.severity)}>
                            {severityLabel(row.severity)}
                          </Badge>
                          <span className="font-medium">{anomalyLabel(row.anomaly_type)}</span>
                        </div>
                        <span className="max-w-[280px] truncate text-xs text-foreground-soft">
                          {detailSummary(row)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground-soft">
                      <div className="grid gap-1">
                        <span>{eventLabel(row.event_type)} · IP {row.client_ip ?? '—'}</span>
                        <span>
                          GPS {row.gps_accuracy_m === null ? '—' : `${Math.round(row.gps_accuracy_m)}m`} ·
                          设备 {shortId(row.device_id)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {row.confidence_score ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={resolvingId === row.id}
                        onClick={() => void onResolve(row)}
                      >
                        <CheckCircle2 className="size-4" />
                        已核查
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-SG', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Singapore'
  }).format(date);
}

function severityVariant(severity: AttendanceAnomalyRow['severity']) {
  if (severity === 'high') return 'danger' as const;
  return 'outline' as const;
}

function severityLabel(severity: AttendanceAnomalyRow['severity']) {
  if (severity === 'high') return '高';
  if (severity === 'medium') return '中';
  return '低';
}

function eventLabel(eventType: string | null): string {
  switch (eventType) {
    case 'clock_in':
      return '上班';
    case 'clock_out':
      return '下班';
    case 'break_start':
      return '休息开始';
    case 'break_end':
      return '休息结束';
    default:
      return '打卡';
  }
}

function anomalyLabel(type: string): string {
  switch (type) {
    case 'missing_device_fingerprint':
      return '缺少设备指纹';
    case 'new_device':
      return '新设备';
    case 'blocked_device':
      return '被封锁设备';
    case 'device_seen_on_other_staff':
      return '设备疑似共用';
    case 'missing_gps':
      return '缺少 GPS';
    case 'low_gps_accuracy':
      return 'GPS 精度低';
    case 'ip_changed':
      return 'IP 和常用不一致';
    default:
      return type.replaceAll('_', ' ');
  }
}

function detailSummary(row: AttendanceAnomalyRow): string {
  const details = parseDetails(row.details_json);
  if (row.anomaly_type === 'new_device' || row.anomaly_type === 'blocked_device') {
    return `设备 ${shortId(String(details.device_fingerprint ?? row.device_id ?? ''))}`;
  }
  if (row.anomaly_type === 'device_seen_on_other_staff') {
    return `同一设备也出现在员工 ${String(details.other_staff_id ?? '—')}`;
  }
  if (row.anomaly_type === 'low_gps_accuracy') {
    return `GPS 精度 ${String(details.accuracy_m ?? row.gps_accuracy_m ?? '—')}m`;
  }
  return `扣分 ${row.score_delta}`;
}

function parseDetails(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function shortId(value: string | null): string {
  if (!value) return '—';
  return value.length <= 10 ? value : `${value.slice(0, 6)}…${value.slice(-4)}`;
}
