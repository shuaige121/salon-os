'use client';

import * as React from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  Send,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  Users,
  BarChart2
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { formatDateTime, formatMoneyCents } from '@/lib/format';
import {
  MOCK_BROADCASTS,
  storeLabelForBroadcast,
  type Broadcast,
  type BroadcastStatus
} from '@/lib/fixtures/wa';

const STATUS_ICON: Record<BroadcastStatus, React.ReactNode> = {
  draft: <Clock className="size-4 text-muted-foreground" />,
  scheduled: <Clock className="size-4 text-info" />,
  sending: <Loader2 className="size-4 animate-spin text-warn" />,
  sent: <CheckCircle2 className="size-4 text-success" />,
  failed: <XCircle className="size-4 text-danger" />
};

const STATUS_TONE: Record<BroadcastStatus, 'default' | 'success' | 'danger' | 'outline'> = {
  draft: 'outline',
  scheduled: 'outline',
  sending: 'default',
  sent: 'success',
  failed: 'danger'
};

function DeliveryBar({
  bc,
  sentLabel,
  deliveredLabel,
  readLabel
}: {
  bc: Broadcast;
  sentLabel: string;
  deliveredLabel: string;
  readLabel: string;
}) {
  if (bc.recipientCount === 0) return null;
  const delivered = Math.round((bc.deliveredCount / bc.recipientCount) * 100);
  const read = Math.round((bc.readCount / bc.recipientCount) * 100);
  return (
    <div className="space-y-1">
      <div className="h-2 w-full overflow-hidden rounded-full bg-accent">
        <div className="relative h-full">
          <div
            className="absolute left-0 top-0 h-full rounded-full bg-success/40"
            style={{ width: `${delivered}%` }}
          />
          <div
            className="absolute left-0 top-0 h-full rounded-full bg-success"
            style={{ width: `${read}%` }}
          />
        </div>
      </div>
      <div className="flex gap-3 text-[10px] text-muted-foreground">
        <span className="tabular-nums">{sentLabel} {bc.sentCount}</span>
        <span className="tabular-nums">{deliveredLabel} {bc.deliveredCount}</span>
        <span className="tabular-nums">{readLabel} {bc.readCount}</span>
      </div>
    </div>
  );
}

export default function BroadcastHistoryPage() {
  const t = useTranslations('wa.broadcast');
  const locale = useLocale();

  const totalSent = MOCK_BROADCASTS.reduce((s, b) => s + b.sentCount, 0);
  const totalCost = MOCK_BROADCASTS.reduce(
    (s, b) => s + (b.actualCostCents ?? b.estimatedCostCents),
    0
  );

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
          {t('historyTitle')}
        </h1>
        <p className="text-sm text-foreground-soft">{t('historySubtitle')}</p>
      </header>

      {/* Summary stats */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Send className="size-5 text-primary" aria-hidden />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('stats.total')}
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums">{totalSent.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Users className="size-5 text-primary" aria-hidden />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('stats.broadcasts')}
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums">
                {MOCK_BROADCASTS.length}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <BarChart2 className="size-5 text-primary" aria-hidden />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('stats.cost')}
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums">
                {formatMoneyCents(totalCost)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Table — desktop */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('col.template')}</TableHead>
                <TableHead>{t('col.store')}</TableHead>
                <TableHead>{t('col.status')}</TableHead>
                <TableHead className="w-[200px]">{t('col.delivery')}</TableHead>
                <TableHead className="text-right">{t('col.cost')}</TableHead>
                <TableHead>{t('col.createdAt')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {MOCK_BROADCASTS.map((bc) => (
                <TableRow key={bc.id}>
                  <TableCell>
                    <p className="font-medium text-sm">{bc.templateName}</p>
                    <p className="text-xs text-muted-foreground">{bc.createdByStaffName}</p>
                  </TableCell>
                  <TableCell className="text-sm text-foreground-soft">
                    {storeLabelForBroadcast(bc.storeId)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      {STATUS_ICON[bc.status]}
                      <Badge variant={STATUS_TONE[bc.status]} className="text-[10px]">
                        {t(`status.${bc.status}`)}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    <DeliveryBar
                      bc={bc}
                      sentLabel={t('sent')}
                      deliveredLabel={t('delivered')}
                      readLabel={t('read')}
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums text-sm">
                    {bc.actualCostCents !== null
                      ? formatMoneyCents(bc.actualCostCents)
                      : <span className="text-muted-foreground">~{formatMoneyCents(bc.estimatedCostCents)}</span>}
                  </TableCell>
                  <TableCell className="text-xs text-foreground-soft tabular-nums">
                    {formatDateTime(bc.createdAt, locale)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Cards — mobile */}
      <div className="grid gap-3 md:hidden">
        {MOCK_BROADCASTS.map((bc) => (
          <Card key={bc.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-sm">{bc.templateName}</p>
                  <p className="text-xs text-muted-foreground">
                    {storeLabelForBroadcast(bc.storeId)} · {bc.createdByStaffName}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {STATUS_ICON[bc.status]}
                  <Badge variant={STATUS_TONE[bc.status]} className="text-[10px]">
                    {t(`status.${bc.status}`)}
                  </Badge>
                </div>
              </div>
              <DeliveryBar
                bc={bc}
                sentLabel={t('sent')}
                deliveredLabel={t('delivered')}
                readLabel={t('read')}
              />
              <div className="flex items-center justify-between border-t border-border/50 pt-2 text-xs">
                <span className="text-muted-foreground tabular-nums">
                  {formatDateTime(bc.createdAt, locale)}
                </span>
                <span className="font-mono tabular-nums">
                  {bc.actualCostCents !== null
                    ? formatMoneyCents(bc.actualCostCents)
                    : `~${formatMoneyCents(bc.estimatedCostCents)}`}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
