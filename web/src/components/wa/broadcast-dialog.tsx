'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Send, Users, DollarSign, AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { STORE_OPTIONS } from '@/lib/fixtures/stores';
import { formatMoneyCents } from '@/lib/format';
import type { WaTemplate } from '@/lib/fixtures/wa';

interface BroadcastDialogProps {
  template: WaTemplate | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (templateId: string, storeId: string, recipientCount: number) => void;
}

/** Simulated recipient counts per store filter */
function estimateRecipients(storeId: string): number {
  if (storeId === 'all') return 312;
  const MAP: Record<string, number> = {
    store_dan_hana_ion: 82,
    store_dan_hana_suntec: 68,
    store_dan_hana_jurong: 55,
    store_dan_hana_tampines: 47,
    store_dan_hana_ncity: 38,
    store_dan_hana_vivo: 44,
    store_dan_hana_cwp: 42
  };
  return MAP[storeId] ?? 30;
}

export function BroadcastDialog({
  template,
  open,
  onOpenChange,
  onConfirm
}: BroadcastDialogProps) {
  const t = useTranslations('wa.broadcast');
  const [storeId, setStoreId] = React.useState('all');
  const [confirmed, setConfirmed] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setStoreId('all');
      setConfirmed(false);
    }
  }, [open]);

  if (!template) return null;

  const recipientCount = estimateRecipients(storeId);
  const estimatedCostCents = recipientCount * template.costPerSendCents;

  const handleConfirm = () => {
    onConfirm(template.id, storeId, recipientCount);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>
            {t('description', { template: template.displayName })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Store filter */}
          <div className="space-y-2">
            <Label>{t('storeLabel')}</Label>
            <Select value={storeId} onValueChange={setStoreId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allStores')}</SelectItem>
                {STORE_OPTIONS.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Cost estimate banner */}
          <div className="rounded-lg border border-warn/40 bg-warn/5 p-4 space-y-3">
            <div className="flex items-center gap-2 font-medium text-sm">
              <AlertTriangle className="size-4 text-warn" aria-hidden />
              {t('estimateBanner')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2 text-sm">
                <Users className="size-4 text-muted-foreground" aria-hidden />
                <span>
                  <span className="font-mono font-semibold tabular-nums">
                    {recipientCount}
                  </span>
                  {' '}{t('recipients')}
                </span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <DollarSign className="size-4 text-muted-foreground" aria-hidden />
                <span>
                  {t('estimatedCost')}{' '}
                  <span className="font-mono font-semibold tabular-nums text-warn">
                    {formatMoneyCents(estimatedCostCents)}
                  </span>
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('costDisclaimer', {
                perSend: formatMoneyCents(template.costPerSendCents)
              })}
            </p>
          </div>

          {/* Confirmation checkbox */}
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[oklch(0.63_0.135_40)]"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span className="text-sm text-foreground-soft">
              {t('confirmCheck', {
                count: recipientCount,
                cost: formatMoneyCents(estimatedCostCents)
              })}
            </span>
          </label>

          {/* Template preview badge */}
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[11px]">
              {template.name}
            </Badge>
            <Badge variant="outline" className="text-[11px]">
              {template.variables.length} {t('variables')}
            </Badge>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button
            disabled={!confirmed}
            onClick={handleConfirm}
            className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Send className="size-4" />
            {t('send', { count: recipientCount })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
