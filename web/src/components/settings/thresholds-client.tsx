'use client';

import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function ThresholdsClient() {
  return (
    <Card className="rounded-lg border shadow-sm">
      <CardContent className="flex items-start gap-3 p-6">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-foreground">财务阈值尚未接入后端</p>
          <p className="text-muted-foreground">
            原页面把阈值写进 localStorage。现在已禁用本地保存；需要补真实 settings API、权限和审计后再开放。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
