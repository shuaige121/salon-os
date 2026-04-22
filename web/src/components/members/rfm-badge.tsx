'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { RfmBucket } from '@/lib/fixtures/members';

/**
 * RFM bucket badge. Tone map is shared by list chip filter + table + detail
 * card header so colours stay legible across contexts.
 *   Champion / Loyal / Regular   — success / default / default
 *   New                          — info (warm honey via warn token)
 *   AtRisk                       — warn
 *   Dead / Lost                  — danger
 *   Others                       — outline
 */
const TONE: Record<
  RfmBucket,
  'default' | 'success' | 'danger' | 'outline'
> = {
  Champion: 'success',
  Loyal: 'success',
  Regular: 'default',
  New: 'default',
  AtRisk: 'default',
  Dead: 'danger',
  Lost: 'danger',
  Others: 'outline'
};

const EXTRA: Partial<Record<RfmBucket, string>> = {
  Champion:
    'bg-[oklch(0.88_0.08_150)] text-[oklch(0.28_0.14_150)] border-transparent',
  Loyal:
    'bg-[oklch(0.92_0.05_150)] text-[oklch(0.32_0.12_150)] border-transparent',
  Regular:
    'bg-[oklch(0.93_0.02_75)] text-[oklch(0.35_0.04_75)] border-transparent',
  New: 'bg-[oklch(0.90_0.07_230)] text-[oklch(0.30_0.12_230)] border-transparent',
  AtRisk:
    'bg-[oklch(0.90_0.10_80)] text-[oklch(0.35_0.15_80)] border-transparent',
  Dead: 'bg-[oklch(0.90_0.08_40)] text-[oklch(0.35_0.16_40)] border-transparent',
  Lost: 'bg-[oklch(0.90_0.10_25)] text-[oklch(0.38_0.18_25)] border-transparent',
  Others:
    'bg-transparent border border-border-strong text-foreground-soft'
};

export function RfmBadge({
  bucket,
  className
}: {
  bucket: RfmBucket;
  className?: string;
}) {
  const t = useTranslations('members.rfm');
  return (
    <Badge
      variant={TONE[bucket] ?? 'default'}
      className={cn('text-[11px] tracking-wide', EXTRA[bucket], className)}
    >
      {t(bucket)}
    </Badge>
  );
}

export const RFM_BUCKETS: readonly RfmBucket[] = [
  'Champion',
  'Loyal',
  'Regular',
  'New',
  'AtRisk',
  'Dead',
  'Lost'
] as const;
