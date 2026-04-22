import { Badge } from '@/components/ui/badge';
import type { Nationality } from '@/lib/fixtures/staff';

// Tiny pure component used in list + detail so style stays consistent.
export function NationalityBadge({ nationality }: { nationality: Nationality }) {
  const label =
    nationality === 'SGP' ? 'SGP' : nationality === 'MYS' ? 'MYS' : nationality === 'CHN' ? 'CHN' : 'Other';
  return (
    <Badge variant="outline" className="font-mono text-[11px] tracking-wider">
      {label}
    </Badge>
  );
}
