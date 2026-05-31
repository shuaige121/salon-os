'use client';

import useSWR from 'swr';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { IR8A_ROWS, type Ir8aRow } from '@/lib/fixtures/reports/compliance';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { apiFetch } from '@/lib/api/client';

/**
 * Real IR8A rows from `GET /api/reports/ir8a` (routes.ts L696-701). The
 * endpoint already returns the `Ir8aRow` shape (entityId/entityName/year/
 * headcount/totalGrossCents/totalCpfCents/aisStatus/submittedAt/receiptNo),
 * so we fetch it and re-assert the type without remapping.
 */
async function fetchIr8a(): Promise<Ir8aRow[]> {
  const rows = await apiFetch<Ir8aRow[]>('/api/reports/ir8a');
  return rows ?? [];
}

const STATUS_LABELS: Record<string, string> = { pending: '待提交', submitted: '已提交 AIS', accepted: 'IRAS 已接受' };
const STATUS_VARIANT: Record<string, 'default' | 'success' | 'outline'> = {
  pending: 'outline',
  submitted: 'default',
  accepted: 'success'
};

export function Ir8aClient({ locale: _locale }: { locale: string }) {
  const { data: rows, error, isLoading } = useSWR('ir8a', fetchIr8a);
  // Typed empty fallback; cast keeps `.map` callbacks strictly typed.
  const data = (rows ?? []) as typeof IR8A_ROWS;

  // Due date: 1 Mar of following year per IRAS
  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Card>
          <CardContent className="p-4 text-sm text-danger">
            无法加载 IR8A 报表数据，请稍后重试。
          </CardContent>
        </Card>
      ) : null}

      {!error && !isLoading && data.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-foreground-soft">
            暂无 IR8A 数据。
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-4 text-sm text-foreground-soft">
          <p>
            <span className="font-semibold text-foreground">提交截止：</span>每年 3 月 1 日前通过 AIS 提交上一年度全体员工 IR8A。
            晚于截止日按每张 $250 罚款（Employment Act §99）。
          </p>
        </CardContent>
      </Card>

      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {data.map((r) => (
          <Card key={`${r.entityId}-${r.year}`}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{r.entityName.replace(' Pte Ltd', '')}</p>
                  <p className="text-xs text-foreground-soft">{r.year} 年 · {r.headcount} 人</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm tabular-nums">{formatCents(r.totalGrossCents)}</p>
                  <Badge variant={STATUS_VARIANT[r.aisStatus]}>{STATUS_LABELS[r.aisStatus]}</Badge>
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
                <th className="px-4 py-3 font-medium">法人</th>
                <th className="px-4 py-3 text-right font-medium">年度</th>
                <th className="px-4 py-3 text-right font-medium">人数</th>
                <th className="px-4 py-3 text-right font-medium">总薪酬</th>
                <th className="px-4 py-3 text-right font-medium">总 CPF</th>
                <th className="px-4 py-3 font-medium">AIS 状态</th>
                <th className="px-4 py-3 font-medium">提交日期</th>
                <th className="px-4 py-3 font-medium">收据号</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={`${r.entityId}-${r.year}`} className="border-b border-border/50 hover:bg-accent/40">
                  <td className="px-4 py-2.5 text-xs font-medium">{r.entityName.replace(' Pte Ltd', '')}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.year}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.headcount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.totalGrossCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(r.totalCpfCents)}</td>
                  <td className="px-4 py-2.5"><Badge variant={STATUS_VARIANT[r.aisStatus]}>{STATUS_LABELS[r.aisStatus]}</Badge></td>
                  <td className="px-4 py-2.5 font-mono text-xs text-foreground-soft">{r.submittedAt ?? '—'}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-foreground-soft">{r.receiptNo ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
