import { Badge } from '@/components/ui/badge';

export function NationalityBadge({ nationality }: { nationality?: string | null }) {
  return <Badge variant="outline">{nationality || '—'}</Badge>;
}
