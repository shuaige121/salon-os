'use client';

import { Badge } from '@/components/ui/badge';
import type { ComplaintStatus } from '@/lib/fixtures/complaints';

const STATUS_LABELS: Record<ComplaintStatus, string> = {
  received: '已收到',
  in_review: '处理中',
  resolved: '已解决',
  escalated: '已升级',
  closed: '已关闭'
};

const STATUS_TONE: Record<ComplaintStatus, 'default' | 'success' | 'danger' | 'outline'> = {
  received: 'default',
  in_review: 'default',
  resolved: 'success',
  escalated: 'danger',
  closed: 'outline'
};

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  return (
    <Badge variant={STATUS_TONE[status]} className="text-[10px]">
      {STATUS_LABELS[status]}
    </Badge>
  );
}
