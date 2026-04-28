import { Badge } from '@/components/ui/badge';

export function SeverityBadge({ severity }: { severity: string }) {
  return <Badge variant="outline">{severity}</Badge>;
}
