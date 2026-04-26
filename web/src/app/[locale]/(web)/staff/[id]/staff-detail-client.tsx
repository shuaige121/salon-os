'use client';

/**
 * P5-C2 · Staff detail — live client.
 *
 * Fetches `/api/employees/:id` via SWR. Four states:
 *   - loading   → skeleton card
 *   - 404       → "employee not found" block (no notFound() here — we
 *                  stay on-page so the user keeps locale + back button)
 *   - 403       → same treatment as 404 from a UX standpoint (manager
 *                  trying to peek another store's employee)
 *   - ok        → basic info card + inline performance mini-block
 */

import useSWR from 'swr';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { ApiError } from '@/lib/api/client';
import { formatCents } from '@/lib/fixtures/format';
import {
  getStaffPerformance,
  type PerformanceResponse
} from '@/lib/api/reports';

interface EmployeeDetail {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  store_id: string | null;
  title: string | null;
  status: string;
  hire_date: string | null;
  termination_date: string | null;
  nationality: string | null;
  work_pass: string | null;
  monthly_base_cents: number | null;
  commission_bp: number | null;
  levy_cents_monthly: number | null;
  needs_review: 0 | 1;
  source: string | null;
  has_login: 0 | 1;
  effective_store_id: string | null;
  store_name: string | null;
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

export function StaffDetailLiveClient({
  id,
  locale: _locale
}: {
  id: string;
  locale: string;
}) {
  const t = useTranslations('staff.detail');

  const { data, error, isLoading } = useSWR<EmployeeDetail>(
    `/api/employees/${id}`,
    () => apiFetch<EmployeeDetail>(`/api/employees/${encodeURIComponent(id)}`)
  );

  // Perf summary (MTD)
  const from = mtdStart();
  const to = todaySGT();
  const { data: perfData } = useSWR<PerformanceResponse>(
    data ? `/api/reports/staff/performance?from=${from}&to=${to}` : null,
    () => getStaffPerformance({ from, to })
  );

  const myPerf = perfData?.rows.find((r) => r.staff_id === id);

  return (
    <div className="flex flex-col gap-6 px-4 py-8 lg:px-8">
      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link href="/staff" className="inline-flex items-center gap-2">
            <ArrowLeft className="size-4" /> {t('back')}
          </Link>
        </Button>
      </div>

      {isLoading && (
        <Card>
          <CardContent className="p-8">
            <div className="h-10 w-40 animate-pulse rounded bg-muted/60" />
            <div className="mt-4 h-5 w-60 animate-pulse rounded bg-muted/40" />
          </CardContent>
        </Card>
      )}

      {error && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-6 text-sm">
            <p className="font-medium text-destructive">
              {error instanceof ApiError && error.status === 404
                ? '未找到该员工'
                : error instanceof ApiError && error.status === 403
                  ? '无权限查看该员工（跨门店）'
                  : '加载员工失败'}
            </p>
            <p className="mt-1 text-muted-foreground">
              {(error as Error).message}
            </p>
          </CardContent>
        </Card>
      )}

      {data && (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <Card className="h-fit">
            <CardContent className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl italic text-foreground">
                    {data.name}
                  </h1>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    {data.code ?? '—'}
                  </p>
                </div>
                <Badge
                  variant={data.status === 'active' ? 'success' : 'outline'}
                >
                  {data.status}
                </Badge>
              </div>
              <Separator />
              <InfoRow label={t('code')} value={data.code ?? '—'} mono />
              <InfoRow label={t('mobile')} value={data.phone ?? '—'} mono />
              <InfoRow
                label={t('store')}
                value={data.store_name ?? data.effective_store_id ?? '—'}
              />
              <InfoRow
                label={t('nationality')}
                value={data.nationality ?? '—'}
              />
              <InfoRow label={t('hiredAt')} value={data.hire_date ?? '—'} mono />
              {data.termination_date && (
                <InfoRow
                  label="离职日期"
                  value={data.termination_date}
                  mono
                />
              )}
              <InfoRow label="职位" value={data.title ?? '—'} />
              {data.monthly_base_cents !== null && (
                <InfoRow
                  label="基本薪"
                  value={formatCents(data.monthly_base_cents)}
                  mono
                />
              )}
              {data.commission_bp !== null && data.commission_bp > 0 && (
                <InfoRow
                  label="佣金率"
                  value={`${(data.commission_bp / 100).toFixed(2)}%`}
                  mono
                />
              )}
              {data.needs_review === 1 && (
                <Badge variant="outline" className="text-amber-700">
                  订单派生记录 · 待审核
                </Badge>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold">业绩概览 · MTD</h2>
                  <p className="text-xs text-muted-foreground">
                    {from} ~ {to}
                  </p>
                </div>
                {myPerf ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MetricCard
                      label="服务营收"
                      value={formatCents(Number(myPerf.revenue_cents))}
                    />
                    <MetricCard label="订单数" value={String(myPerf.order_count)} />
                    <MetricCard
                      label="均单价"
                      value={formatCents(Number(myPerf.avg_ticket_cents))}
                    />
                    <MetricCard
                      label="佣金"
                      value={formatCents(Number(myPerf.commission_cents))}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    本月暂无业绩数据
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className={mono ? 'font-mono text-sm' : 'text-sm'}>{value}</span>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-elev p-3">
      <p className="text-xs uppercase tracking-wide text-foreground-soft">
        {label}
      </p>
      <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
        {value}
      </p>
    </div>
  );
}
