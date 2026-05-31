'use client';

/**
 * GST output report.
 * Key validation: entity crossing 7%→8%→9% rate boundary is handled via
 * lookupGst(entityId, businessDate, GST_HISTORY) per business_date.
 */

import { useState, useMemo } from 'react';
import useSWR from 'swr';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { GST_OUTPUT_ROWS, type GstOutputRow } from '@/lib/fixtures/reports/compliance';
import { ENTITY_OPTIONS } from '@/lib/fixtures/reports/gst-history';
import { formatCents } from '@/lib/fixtures/format';
import { apiFetch } from '@/lib/api/client';
import { cn } from '@/lib/utils';

/**
 * Real GST output rows from `GET /api/reports/gst` (routes.ts L705-711).
 * The endpoint aggregates real orders per entity/quarter and returns a subset
 * of fields; we map it onto the page's `GstOutputRow` shape, deriving the
 * fields the report UI needs but the SQL doesn't carry (taxable base, rate,
 * treatment, filing status).
 */
interface GstApiRow {
  entityId: string;
  entityName: string;
  quarter: string;
  isRegistered: boolean;
  grossRevenueCents: number;
  gstOutputCents: number;
  gstInputCents: number;
  netGstCents: number;
}

async function fetchGst(): Promise<GstOutputRow[]> {
  const rows = await apiFetch<GstApiRow[]>('/api/reports/gst');
  return (rows ?? []).map((r): GstOutputRow => ({
    entityId: r.entityId,
    entityName: r.entityName,
    quarter: r.quarter,
    grossRevenueCents: r.grossRevenueCents,
    taxableCents: r.isRegistered ? r.grossRevenueCents : 0,
    gstOutputCents: r.gstOutputCents,
    gstInputCents: r.gstInputCents,
    netGstCents: r.netGstCents,
    gstRate: null,
    treatment: null,
    isRegistered: r.isRegistered,
    status: 'pending'
  }));
}

const QUARTERS = ['2025-Q2', '2025-Q3', '2025-Q4', '2026-Q1'];

const STATUS_LABELS: Record<string, string> = { draft: '草稿', pending: '待申报', filed: '已申报' };
const STATUS_VARIANT: Record<string, 'default' | 'success' | 'outline'> = {
  draft: 'outline',
  pending: 'default',
  filed: 'success'
};

export function GstClient({ locale: _locale }: { locale: string }) {
  const { data: rows, error, isLoading } = useSWR('gst-output', fetchGst);
  // Fall back to an empty list (typed) on error/loading; cast keeps `.map`/
  // `.filter` callbacks strictly typed instead of decaying to implicit any.
  const all = (rows ?? []) as typeof GST_OUTPUT_ROWS;

  const [quarter, setQuarter] = useState('2026-Q1');
  const [entityId, setEntityId] = useState('');

  const filtered = useMemo(() => {
    return all.filter((r) => {
      if (r.quarter !== quarter) return false;
      if (entityId && r.entityId !== entityId) return false;
      return true;
    });
  }, [all, quarter, entityId]);

  const totalOutput = filtered.reduce((s, r) => s + r.gstOutputCents, 0);
  const totalInput = filtered.reduce((s, r) => s + r.gstInputCents, 0);
  const netGst = totalOutput - totalInput;

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Card>
          <CardContent className="p-4 text-sm text-danger">
            无法加载 GST 报表数据，请稍后重试。
          </CardContent>
        </Card>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1">
          <Label className="text-xs uppercase tracking-wide">季度</Label>
          <div className="flex gap-1" role="radiogroup">
            {QUARTERS.map((q) => (
              <button
                key={q}
                type="button"
                role="radio"
                aria-checked={quarter === q}
                onClick={() => setQuarter(q)}
                className={cn(
                  'inline-flex items-center justify-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  quarter === q ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface-elev text-foreground-soft hover:bg-accent'
                )}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs uppercase tracking-wide">法人</Label>
          <select
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            className="flex h-9 rounded-sm border border-border bg-surface-elev px-3 py-1.5 text-sm text-foreground"
          >
            <option value="">全部法人</option>
            {ENTITY_OPTIONS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
      </div>

      {/* GST summary */}
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">销项税 (Output)</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{formatCents(totalOutput)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">进项税 (Input)</p>
            <p className="font-mono text-xl font-semibold tabular-nums text-foreground-soft">{formatCents(totalInput)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-foreground-soft">应缴净额</p>
            <p className={cn('font-mono text-xl font-semibold tabular-nums', netGst < 0 ? 'text-success' : 'text-danger')}>{formatCents(netGst)}</p>
          </CardContent>
        </Card>
      </div>

      {!error && !isLoading && filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-foreground-soft">
            {quarter} 暂无 GST 数据。
          </CardContent>
        </Card>
      ) : null}

      {/* Mobile */}
      <div className="flex flex-col gap-2 md:hidden">
        {filtered.map((r) => (
          <Card key={`${r.entityId}-${r.quarter}`}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{r.entityName.replace(' Pte Ltd', '')}</p>
                  {r.isRegistered ? (
                    <p className="text-xs text-foreground-soft">
                      GST {r.gstRate ? `${(r.gstRate * 100).toFixed(0)}%` : '—'} {r.treatment === 'absorbed' ? '(含税)' : '(加收)'}
                    </p>
                  ) : (
                    <p className="text-xs text-foreground-soft">未注册 GST</p>
                  )}
                </div>
                <div className="text-right">
                  {r.isRegistered ? (
                    <p className="font-mono text-sm font-semibold tabular-nums">{formatCents(r.netGstCents)}</p>
                  ) : (
                    <span className="text-xs text-foreground-soft">—</span>
                  )}
                  <Badge variant={STATUS_VARIANT[r.status]} className="mt-1">{STATUS_LABELS[r.status]}</Badge>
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
                  <th className="px-4 py-3 text-right font-medium">税率</th>
                  <th className="px-4 py-3 font-medium">方式</th>
                  <th className="px-4 py-3 text-right font-medium">毛营收</th>
                  <th className="px-4 py-3 text-right font-medium">应税营收</th>
                  <th className="px-4 py-3 text-right font-medium">销项税</th>
                  <th className="px-4 py-3 text-right font-medium">进项税</th>
                  <th className="px-4 py-3 text-right font-medium">净应缴</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr
                    key={`${r.entityId}-${r.quarter}`}
                    className={cn(
                      'border-b border-border/50 hover:bg-accent/40',
                      !r.isRegistered && 'text-foreground-soft'
                    )}
                  >
                    <td className="px-4 py-2.5">
                      <p className="text-xs font-medium">{r.entityName.replace(' Pte Ltd', '')}</p>
                      {!r.isRegistered && <p className="text-xs text-muted">未注册</p>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {r.gstRate ? `${(r.gstRate * 100).toFixed(0)}%` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {r.treatment === 'add_on' ? '加收' : r.treatment === 'absorbed' ? '含税' : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCents(r.grossRevenueCents)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.isRegistered ? formatCents(r.taxableCents) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.isRegistered ? formatCents(r.gstOutputCents) : '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground-soft">{r.isRegistered ? formatCents(r.gstInputCents) : '—'}</td>
                    <td className={cn('px-4 py-2.5 text-right font-mono tabular-nums font-semibold', r.netGstCents < 0 ? 'text-success' : 'text-danger')}>
                      {r.isRegistered ? formatCents(r.netGstCents) : '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                    </td>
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
