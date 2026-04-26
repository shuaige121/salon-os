'use client';

/**
 * P5-C2 · Staff commission report — live `/api/reports/staff/commission`.
 *
 * Swapped from `COMMISSION_ROWS` fixture to SWR. Commission calc uses the
 * flat `emp_employees.commission_bp` rate for now (TODO: P5-D1 will add
 * tiered + VIP bonus). Range default = current SGT month MTD.
 */

import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { formatCents } from '@/lib/fixtures/format';
import {
  getStaffCommission,
  type CommissionResponse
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

export function CommissionClient({ locale: _locale }: { locale: string }) {
  const from = mtdStart();
  const to = todaySGT();
  const key = `/api/reports/staff/commission?from=${from}&to=${to}`;

  const { data, error, isLoading } = useSWR<CommissionResponse>(
    key,
    () => getStaffCommission({ from, to })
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
          无法加载佣金报表：{(error as Error).message || '未知错误'}
        </CardContent>
      </Card>
    );
  }

  const rows = data?.rows ?? [];

  const totalCommission = rows.reduce(
    (s, r) => s + Number(r.commission_cents),
    0
  );
  const totalRevenue = rows.reduce((s, r) => s + Number(r.revenue_cents), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">
              总营收
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums">
              {formatCents(totalRevenue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">
              佣金总额
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums text-success">
              {formatCents(totalCommission)}
            </p>
          </CardContent>
        </Card>
      </div>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-foreground-soft">
            本时间段暂无佣金数据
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
                        {r.store_name ?? '—'} · {r.commission_rate_pct}%
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold tabular-nums">
                        {formatCents(Number(r.commission_cents))}
                      </p>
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
                    <th className="px-4 py-3 text-right font-medium">
                      服务营收
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      佣金率
                    </th>
                    <th className="px-4 py-3 text-right font-medium">佣金</th>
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
                        {formatCents(Number(r.revenue_cents))}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {r.commission_rate_pct}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-success">
                        {formatCents(Number(r.commission_cents))}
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
