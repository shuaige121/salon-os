'use client';

import { useState, useMemo } from 'react';
import useSWR from 'swr';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { CPF_SUBMISSIONS, type CpfSubmission } from '@/lib/fixtures/reports/compliance';
import { ENTITY_OPTIONS } from '@/lib/fixtures/reports/gst-history';
import { formatCents } from '@/lib/fixtures/format';
import { apiFetch } from '@/lib/api/client';

/**
 * Real CPF submissions from `GET /api/reports/cpf` (routes.ts L689-694). The
 * endpoint already returns the `CpfSubmission` shape (entityId/entityName/
 * month/headcount/employeeContributionCents/employerContributionCents/
 * totalCpfCents/sdlCents/fwlCents/totalPayableCents/status/submittedAt/
 * receiptNo), so we fetch it and re-assert the type without remapping.
 */
async function fetchCpf(): Promise<CpfSubmission[]> {
  const rows = await apiFetch<CpfSubmission[]>('/api/reports/cpf');
  return rows ?? [];
}

const STATUS_LABELS: Record<string, string> = { draft: '草稿', submitted: '已提交', paid: '已缴' };
const STATUS_VARIANT: Record<string, 'default' | 'success' | 'outline'> = {
  draft: 'outline',
  submitted: 'default',
  paid: 'success'
};

const REG_ENTITIES = ENTITY_OPTIONS.filter((e) => ['entA', 'entB', 'entC', 'entD'].includes(e.id));

export function CpfClient({ locale: _locale }: { locale: string }) {
  const { data: rows, error, isLoading } = useSWR('cpf', fetchCpf);
  // Typed empty fallback; cast keeps `.filter`/`.map` callbacks strictly typed.
  const all = (rows ?? []) as typeof CPF_SUBMISSIONS;

  const [entityId, setEntityId] = useState('');

  const filtered = useMemo(() => entityId ? all.filter((r) => r.entityId === entityId) : all, [all, entityId]);

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Card>
          <CardContent className="p-4 text-sm text-danger">
            无法加载 CPF 报表数据，请稍后重试。
          </CardContent>
        </Card>
      ) : null}

      {!error && !isLoading && filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-foreground-soft">
            暂无 CPF 数据。
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-1">
        <Label className="text-xs uppercase tracking-wide">法人</Label>
        <select
          value={entityId}
          onChange={(e) => setEntityId(e.target.value)}
          className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground"
        >
          <option value="">全部</option>
          {REG_ENTITIES.map((e) => <option key={e.id} value={e.id}>{e.name.replace(' Pte Ltd', '')}</option>)}
        </select>
      </div>

      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {filtered.map((r) => (
          <Card key={`${r.entityId}-${r.month}`}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{r.entityName.replace(' Pte Ltd', '')}</p>
                  <p className="text-xs text-foreground-soft">{r.month} · {r.headcount}人</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-semibold tabular-nums">{formatCents(r.totalPayableCents)}</p>
                  <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">法人</th>
                  <th className="px-4 py-3 text-right font-medium">月份</th>
                  <th className="px-4 py-3 text-right font-medium">人数</th>
                  <th className="px-4 py-3 text-right font-medium">员工 CPF</th>
                  <th className="px-4 py-3 text-right font-medium">雇主 CPF</th>
                  <th className="px-4 py-3 text-right font-medium">SDL</th>
                  <th className="px-4 py-3 text-right font-medium">FWL</th>
                  <th className="px-4 py-3 text-right font-medium">合计</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 font-medium">收据号</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={`${r.entityId}-${r.month}`} className="border-b border-border/50 hover:bg-accent/40">
                    <td className="px-4 py-2.5 text-xs font-medium">{r.entityName.replace(' Pte Ltd', '')}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{r.month}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.headcount}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(r.employeeContributionCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(r.employerContributionCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{formatCents(r.sdlCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{r.fwlCents > 0 ? formatCents(r.fwlCents) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatCents(r.totalPayableCents)}</td>
                    <td className="px-4 py-2.5"><Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge></td>
                    <td className="px-4 py-2.5 font-mono text-xs text-foreground-soft">{r.receiptNo ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
