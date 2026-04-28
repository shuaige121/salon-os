'use client';

import { Percent } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function DiscountTiersClient() {
  return (
    <Card className="rounded-lg border shadow-sm">
      <CardContent className="flex items-start gap-3 p-6">
        <Percent className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-foreground">折扣等级尚未接入后端</p>
          <p className="text-muted-foreground">
            原页面只修改浏览器内存。需要补真实折扣等级表、权限和审计后，才能恢复编辑。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
