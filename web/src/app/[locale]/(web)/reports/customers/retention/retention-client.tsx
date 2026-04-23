'use client';

import useSWR from 'swr';
import { Card, CardContent } from '@/components/ui/card';
import { RETENTION_COHORTS } from '@/lib/fixtures/reports/customers';
import { cn } from '@/lib/utils';

async function fetch() { return RETENTION_COHORTS; }

/** Heat-map style colour based on retention % */
function retentionColor(pct: number): string {
  if (pct >= 80) return 'bg-[color-mix(in_oklch,var(--color-success)_60%,var(--color-surface-elev))] text-foreground';
  if (pct >= 60) return 'bg-[color-mix(in_oklch,var(--color-success)_30%,var(--color-surface-elev))] text-foreground';
  if (pct >= 40) return 'bg-[color-mix(in_oklch,var(--color-warn)_25%,var(--color-surface-elev))] text-foreground';
  if (pct >= 20) return 'bg-[color-mix(in_oklch,var(--color-danger)_20%,var(--color-surface-elev))] text-foreground';
  return 'bg-[color-mix(in_oklch,var(--color-danger)_35%,var(--color-surface-elev))] text-foreground';
}

export function RetentionClient({ locale: _locale }: { locale: string }) {
  const { data: cohorts } = useSWR('retention', fetch);
  const rows = cohorts ?? RETENTION_COHORTS;

  const maxMonths = Math.max(...rows.map((r) => r.retentionPct.length));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                  <th className="px-4 py-3 font-medium">队列</th>
                  <th className="px-4 py-3 text-right font-medium">初始</th>
                  {Array.from({ length: maxMonths }).map((_, i) => (
                    <th key={i} className="px-3 py-3 text-center font-medium">+{i}月</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.cohort} className="border-b border-border/50">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-xs">{r.cohort}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.initialCount}</td>
                    {r.retentionPct.map((pct, i) => (
                      <td key={i} className={cn('px-3 py-2.5 text-center font-mono tabular-nums text-xs', retentionColor(pct))}>
                        {pct}%
                      </td>
                    ))}
                    {Array.from({ length: maxMonths - r.retentionPct.length }).map((_, i) => (
                      <td key={`empty-${i}`} className="px-3 py-2.5 text-center text-foreground-soft">—</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-foreground-soft px-1">
        颜色说明：<span className="inline-block size-2 rounded bg-success/60" /> ≥80% · <span className="inline-block size-2 rounded bg-success/30" /> ≥60% · <span className="inline-block size-2 rounded bg-warn/25" /> ≥40% · <span className="inline-block size-2 rounded bg-danger/20" /> ≥20% · <span className="inline-block size-2 rounded bg-danger/35" /> &lt;20%
      </p>
    </div>
  );
}
