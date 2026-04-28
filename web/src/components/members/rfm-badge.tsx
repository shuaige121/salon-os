import { Badge } from '@/components/ui/badge';

export function RfmBadge({ bucket }: { bucket?: string | null }) {
  return <Badge variant="outline">{bucket || '—'}</Badge>;
}
