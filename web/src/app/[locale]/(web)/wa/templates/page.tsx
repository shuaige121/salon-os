'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TemplateCard } from '@/components/wa/template-card';
import { BroadcastDialog } from '@/components/wa/broadcast-dialog';
import { MOCK_WA_TEMPLATES } from '@/lib/fixtures/wa';
import type { WaTemplate } from '@/lib/fixtures/wa';
import { toast } from 'sonner';

export default function WaTemplatesPage() {
  const t = useTranslations('wa.templates');
  const [broadcastTarget, setBroadcastTarget] = React.useState<WaTemplate | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const handleUseBroadcast = (tpl: WaTemplate) => {
    setBroadcastTarget(tpl);
    setDialogOpen(true);
  };

  const handleBroadcastConfirm = (
    templateId: string,
    storeId: string,
    recipientCount: number
  ) => {
    // Mock — real send lands in C11 (backend)
    toast.success(t('broadcastQueued', { count: recipientCount }));
  };

  const approved = MOCK_WA_TEMPLATES.filter((t) => t.status === 'APPROVED');
  const pending = MOCK_WA_TEMPLATES.filter((t) => t.status !== 'APPROVED');

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">
            {t('subtitle', { total: MOCK_WA_TEMPLATES.length })}
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" disabled>
          <Plus className="size-4" />
          {t('newTemplate')}
          <Badge variant="outline" className="ml-1 text-[9px]">Meta 侧管理</Badge>
        </Button>
      </header>

      {/* Approved */}
      {approved.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground-soft">
            {t('approvedSection')} ({approved.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {approved.map((tpl) => (
              <TemplateCard
                key={tpl.id}
                template={tpl}
                onUseBroadcast={handleUseBroadcast}
              />
            ))}
          </div>
        </section>
      )}

      {/* Pending / Rejected */}
      {pending.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground-soft">
            {t('otherSection')} ({pending.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pending.map((tpl) => (
              <TemplateCard key={tpl.id} template={tpl} />
            ))}
          </div>
        </section>
      )}

      <BroadcastDialog
        template={broadcastTarget}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConfirm={handleBroadcastConfirm}
      />
    </div>
  );
}
