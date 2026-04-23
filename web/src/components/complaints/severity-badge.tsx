'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ComplaintSeverity } from '@/lib/fixtures/complaints';

const SEVERITY_CONFIG: Record<
  ComplaintSeverity,
  { label: string; className: string }
> = {
  P0: { label: 'P0', className: 'bg-danger/10 text-danger border-danger/30' },
  P1: { label: 'P1', className: 'bg-warn/10 text-warn border-warn/30' },
  P2: { label: 'P2', className: 'bg-info/10 text-info border-info/30' },
  P3: { label: 'P3', className: 'bg-muted/10 text-muted-foreground border-border' }
};

export function SeverityBadge({ severity }: { severity: ComplaintSeverity }) {
  const { label, className } = SEVERITY_CONFIG[severity];
  return (
    <Badge variant="outline" className={cn('font-mono text-[10px] font-semibold', className)}>
      {label}
    </Badge>
  );
}

export { SEVERITY_CONFIG };
