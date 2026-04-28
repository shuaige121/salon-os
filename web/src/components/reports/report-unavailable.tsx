'use client';

import { FileWarning } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function ReportUnavailable({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-col gap-6">
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="flex items-start gap-3 p-6">
          <FileWarning className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-foreground">{title}</p>
            <p className="text-muted-foreground">{note}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
