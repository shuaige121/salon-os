'use client';

import { TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function PriceStrategyClient() {
  return (
    <Card className="rounded-lg border shadow-sm">
      <CardContent className="flex items-start gap-3 p-6">
        <TrendingUp className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-foreground">价格策略尚未接入后端</p>
          <p className="text-muted-foreground">
            原开关只是本地状态。需要补价格策略规则表并接入 POS 计价链路后再开放。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
