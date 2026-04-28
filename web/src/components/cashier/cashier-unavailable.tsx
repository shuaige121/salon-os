'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CashierUnavailable({ title, note }: { title: string; note: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-6">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => router.back()}
        className="self-start size-10"
        aria-label="返回"
      >
        <ArrowLeft className="size-5" />
      </Button>
      <section className="rounded-lg border border-border bg-surface p-6">
        <div className="flex items-start gap-3">
          <ReceiptText className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1">
            <p className="font-medium text-foreground">{title}</p>
            <p className="text-sm text-muted-foreground">{note}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
