'use client';

import { Building } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function DepartmentsClient() {
  return (
    <Card className="rounded-lg border shadow-sm">
      <CardContent className="flex items-start gap-3 p-6">
        <Building className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="space-y-1 text-sm">
          <p className="font-medium text-foreground">部门资料尚未接入后端</p>
          <p className="text-muted-foreground">
            当前员工主数据没有 department 表或部门字段；这里不再显示假部门。后续需要先补组织结构表，再恢复新增、编辑和职位绑定。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
