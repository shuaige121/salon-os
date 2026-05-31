'use client';

import { useState, useMemo } from 'react';
import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { GST_OUTPUT_ROWS, buildF5Lines, type GstOutputRow } from '@/lib/fixtures/reports/compliance';
import { formatCents } from '@/lib/fixtures/format';
import { apiFetch } from '@/lib/api/client';
import { cn } from '@/lib/utils';

/**
 * GST F5 is the quarterly GST draft — same source as the GST output report
 * (`GET /api/reports/gst`, routes.ts L705-711). We fetch the real aggregated
 * rows, map onto `GstOutputRow`, then `buildF5Lines` buckets by quarter and
 * sums the F5 boxes. The fields `buildF5Lines` reads (quarter, isRegistered,
 * grossRevenueCents, gstOutputCents, gstInputCents) all come from the API.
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

export function F5Client({ locale: _locale }: { locale: string }) {
  const { data: rows, error } = useSWR('gst-f5', fetchGst);
  // Typed empty fallback; cast keeps buildF5Lines' input strictly typed.
  const all = (rows ?? []) as typeof GST_OUTPUT_ROWS;

  const [quarter, setQuarter] = useState('2026-Q1');

  const lines = useMemo(() => buildF5Lines(all, quarter), [all, quarter]);

  const netGst = lines.find((l) => l.box === '7');

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Card>
          <CardContent className="p-4 text-sm text-danger">
            无法加载 GST F5 数据，请稍后重试。
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="季度">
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

      <Card>
        <CardContent className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-serif text-lg italic">GST F5 草稿</h3>
              <p className="text-sm text-foreground-soft">{quarter} · 已注册法人汇总</p>
            </div>
            {netGst && (
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-foreground-soft">净应缴 / 退</p>
                <p className={cn('font-mono text-2xl font-semibold tabular-nums', (netGst.valueCents ?? 0) < 0 ? 'text-success' : 'text-danger')}>
                  {formatCents(netGst.valueCents ?? 0)}
                </p>
              </div>
            )}
          </div>

          <div className="divide-y divide-border rounded-lg border border-border">
            {lines.map((line) => (
              <div key={line.box} className={cn('flex items-center justify-between px-5 py-3.5', line.box === '7' && 'bg-accent/40 font-semibold')}>
                <div className="flex items-center gap-3">
                  <span className="flex size-7 items-center justify-center rounded-full bg-accent text-xs font-bold text-foreground">
                    {line.box}
                  </span>
                  <span className="text-sm text-foreground">{line.label}</span>
                </div>
                <span className={cn('font-mono tabular-nums', line.box === '7' && (line.valueCents ?? 0) < 0 ? 'text-success' : line.box === '7' ? 'text-danger' : '')}>
                  {line.valueCents !== null ? formatCents(line.valueCents) : '—'}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-4 text-xs text-foreground-soft">
            * 此为系统生成草稿，请在 IRAS myTax Portal 正式申报前核对。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
