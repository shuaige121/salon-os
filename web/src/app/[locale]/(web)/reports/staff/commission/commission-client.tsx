'use client';

import useSWR from 'swr';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { COMMISSION_ROWS } from '@/lib/fixtures/reports/staff-reports';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { cn } from '@/lib/utils';

async function fetch() { return COMMISSION_ROWS; }

const STATUS_LABELS: Record<string, string> = { pending: '待发放', released: '已发放', voided: '已作废' };
const STATUS_VARIANT: Record<string, 'default' | 'success' | 'outline' | 'danger'> = {
  pending: 'default',
  released: 'success',
  voided: 'danger'
};

export function CommissionClient({ locale: _locale }: { locale: string }) {
  const { data: rows } = useSWR('commission', fetch);
  const data = rows ?? COMMISSION_ROWS;

  const totalReleased = data.filter((r) => r.status === 'released').reduce((s, r) => s + r.totalCommissionCents, 0);
  const totalPending = data.filter((r) => r.status === 'pending').reduce((s, r) => s + r.totalCommissionCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">已发放</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-success">{formatCents(totalReleased)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">待发放</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-warn">{formatCents(totalPending)}</p>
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
                  <p className="text-xs text-foreground-soft">{r.storeName} · {r.commissionRatePct}%</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold tabular-nums">{formatCents(r.totalCommissionCents)}</p>
                  <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge>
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
                <th className="px-4 py-3 text-right font-medium">服务营收</th>
                <th className="px-4 py-3 text-right font-medium">佣金率</th>
                <th className="px-4 py-3 text-right font-medium">佣金</th>
                <th className="px-4 py-3 text-right font-medium">VIP 奖金</th>
                <th className="px-4 py-3 text-right font-medium">合计</th>
                <th className="px-4 py-3 font-medium">状态</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.staffId} className="border-b border-border/50 hover:bg-accent/40">
                  <td className="px-4 py-2.5 font-medium">{r.staffName}</td>
                  <td className="px-4 py-2.5 text-foreground-soft">{r.storeName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.serviceRevenueCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.commissionRatePct}%</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.commissionCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.vipBonusCents > 0 ? formatCents(r.vipBonusCents) : '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatCents(r.totalCommissionCents)}</td>
                  <td className="px-4 py-2.5"><Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
