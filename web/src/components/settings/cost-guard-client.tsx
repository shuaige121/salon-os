'use client';

import { Shield } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function CostGuardClient() {
  return (
    <Card className="rounded-lg border shadow-sm">
      <CardContent className="flex items-start gap-3 p-6">
        <Shield className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-foreground">成本护栏配置尚未接入后端</p>
          <p className="text-muted-foreground">
            当前不再显示硬编码 Budget Alert、CPF、SDL 或 FWL 数值。需要先补真实配置表和审计写入，再开放编辑。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
