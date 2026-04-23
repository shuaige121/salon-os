'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { MessageSquare, ChevronDown, ChevronUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoneyCents } from '@/lib/format';
import type { WaTemplate, WaTemplateCategory, WaTemplateStatus } from '@/lib/fixtures/wa';

const CATEGORY_TONE: Record<WaTemplateCategory, 'default' | 'success' | 'outline'> = {
  UTILITY: 'outline',
  MARKETING: 'success',
  AUTHENTICATION: 'default'
};

const STATUS_TONE: Record<WaTemplateStatus, 'success' | 'default' | 'danger'> = {
  APPROVED: 'success',
  PENDING: 'default',
  REJECTED: 'danger'
};

interface TemplateCardProps {
  template: WaTemplate;
  onUseBroadcast?: (tpl: WaTemplate) => void;
}

export function TemplateCard({ template, onUseBroadcast }: TemplateCardProps) {
  const t = useTranslations('wa.templates');
  const [expanded, setExpanded] = React.useState(false);

  const body = template.components.find((c) => c.type === 'BODY')?.text ?? '';
  const header = template.components.find((c) => c.type === 'HEADER')?.text;
  const footer = template.components.find((c) => c.type === 'FOOTER')?.text;

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-3 p-5">
        {/* Row 1 — name + badges */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium leading-snug">{template.displayName}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{template.name}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant={STATUS_TONE[template.status]} className="text-[10px]">
              {t(`status.${template.status}`)}
            </Badge>
            <Badge variant={CATEGORY_TONE[template.category]} className="text-[10px]">
              {t(`category.${template.category}`)}
            </Badge>
          </div>
        </div>

        {/* Message preview */}
        <div className="rounded-md border border-border/60 bg-surface/50 p-3">
          {header && (
            <p className="mb-1.5 text-sm font-semibold">{header}</p>
          )}
          <p className={cn(
            'whitespace-pre-wrap text-sm text-foreground-soft',
            !expanded && 'line-clamp-3'
          )}>
            {body}
          </p>
          {footer && expanded && (
            <p className="mt-1.5 text-[11px] text-muted-foreground">{footer}</p>
          )}
        </div>

        {body.split('\n').length > 3 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-2 text-xs text-muted-foreground"
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? (
              <><ChevronUp className="size-3" /> {t('collapse')}</>
            ) : (
              <><ChevronDown className="size-3" /> {t('expand')}</>
            )}
          </Button>
        )}

        {/* Stats row */}
        <div className="flex flex-wrap items-center gap-4 border-t border-border/50 pt-3 text-xs text-muted-foreground">
          <span>
            <span className="font-mono tabular-nums text-foreground">{template.sentCount.toLocaleString()}</span>
            {' '}{t('sentCount')}
          </span>
          <span>
            <span className="font-mono tabular-nums text-foreground">
              {formatMoneyCents(template.costPerSendCents)}
            </span>
            {' '}{t('perSend')}
          </span>
          <span className="tabular-nums">
            {template.variables.length > 0
              ? t('variables', { n: template.variables.length })
              : t('noVariables')}
          </span>
        </div>

        {/* Action */}
        {template.status === 'APPROVED' && onUseBroadcast && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => onUseBroadcast(template)}
          >
            <MessageSquare className="size-3.5" />
            {t('useBroadcast')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
