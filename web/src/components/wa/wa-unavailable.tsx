'use client';

import { MessageSquare } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function WaUnavailable({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <header className="space-y-1">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">{title}</h1>
      </header>
      <Card className="rounded-lg border shadow-sm">
        <CardContent className="flex items-start gap-3 p-6">
          <MessageSquare className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-foreground">WA 模块尚未接入真实后端</p>
            <p className="text-muted-foreground">{note}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
