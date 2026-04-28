'use client';

import { Calendar } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function PayrollClient() {
  return (
    <Card className="rounded-lg border shadow-sm">
      <CardContent className="flex items-start gap-3 p-6">
        <Calendar className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-foreground">薪资周期配置尚未接入后端</p>
          <p className="text-muted-foreground">
            页面已移除本地保存。后续应使用 payroll_rule_versions 或独立 payroll settings 表作为唯一数据源。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
