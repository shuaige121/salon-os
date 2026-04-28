'use client';

import { SlidersHorizontal } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function SchemeUnavailable({
  title,
  subtitle,
  note
}: {
  title: string;
  subtitle: string;
  note: string;
}) {
  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <div>
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">{title}</h1>
        <p className="mt-1 text-sm text-foreground-soft">{subtitle}</p>
      </div>
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="flex items-start gap-3 p-6">
          <SlidersHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-foreground">此方案尚未接入真实后端</p>
            <p className="text-muted-foreground">{note}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
