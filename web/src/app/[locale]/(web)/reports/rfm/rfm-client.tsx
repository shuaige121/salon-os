'use client';

import { useTranslations } from 'next-intl';
import useSWR from 'swr';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { RFM_SEGMENTS } from '@/lib/fixtures/reports';
import type { RfmBucket, RfmSegment } from '@/lib/fixtures/types';
import { formatCents, formatNumber } from '@/lib/fixtures/format';
import { isLiveMode, apiFetch } from '@/lib/api';

async function fetchRfm(): Promise<RfmSegment[]> {
  if (isLiveMode()) {
    const res = await apiFetch<{
      data: Array<{ bucket: string; count: number; avgBalanceCents: number; avgPoints: number }>;
    }>('/reports/rfm');
    return res.data.map((r) => ({
      bucket: r.bucket as RfmBucket,
      count: r.count,
      avgBalanceCents: r.avgBalanceCents,
      avgConsumeCount: r.avgPoints
    }));
  }
  return RFM_SEGMENTS;
}

/** Token-aware palette — stays warm/Claude-ish across 8 buckets. */
const BUCKET_COLOURS: Record<RfmBucket, string> = {
  Champion: 'var(--color-primary)',
  Loyal: 'color-mix(in oklch, var(--color-primary) 70%, var(--color-accent))',
  Regular: 'var(--color-success)',
  New: 'color-mix(in oklch, var(--color-success) 60%, var(--color-accent))',
  AtRisk: 'var(--color-warn)',
  Lost: 'color-mix(in oklch, var(--color-warn) 55%, var(--color-danger))',
  Dead: 'var(--color-danger)',
  Others: 'var(--color-muted)'
};

export function RfmClient({ locale: _locale }: { locale: string }) {
  const t = useTranslations('reports.rfm');
  const tCols = useTranslations('reports.rfm.columns');
  const tBuckets = useTranslations('reports.rfm.buckets');

  const { data } = useSWR('rfm', fetchRfm);
  const segments = data ?? [];

  const chartData = segments.map((s) => ({
    name: tBuckets(s.bucket),
    bucket: s.bucket,
    value: s.count
  }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="p-5">
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={60}
                  outerRadius={110}
                  strokeWidth={2}
                  stroke="var(--color-surface-elev)"
                >
                  {chartData.map((d) => (
                    <Cell key={d.bucket} fill={BUCKET_COLOURS[d.bucket]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface-elev)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '0.75rem',
                    color: 'var(--color-foreground)',
                    fontSize: '0.8rem'
                  }}
                  formatter={(value, name) => [
                    formatNumber(Number(value ?? 0)),
                    String(name ?? '')
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: '0.8rem', color: 'var(--color-foreground-soft)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
                <th className="px-4 py-3 font-medium">{tCols('bucket')}</th>
                <th className="px-4 py-3 text-right font-medium">{tCols('count')}</th>
                <th className="px-4 py-3 text-right font-medium">
                  {tCols('avgBalance')}
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  {tCols('avgConsume')}
                </th>
                <th className="px-4 py-3 font-medium">{tCols('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {segments.map((s) => (
                <tr
                  key={s.bucket}
                  className="border-b border-border/50 transition-colors hover:bg-accent/40"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="inline-block size-3 rounded-full"
                        style={{ background: BUCKET_COLOURS[s.bucket] }}
                      />
                      <span className="font-medium text-foreground">
                        {tBuckets(s.bucket)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatNumber(s.count)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCents(s.avgBalanceCents)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatNumber(s.avgConsumeCount)}
                  </td>
                  <td className="px-4 py-3">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/members?rfm=${s.bucket}`}>{t('viewMembers')}</Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
