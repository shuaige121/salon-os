'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Clock,
  User,
  Store as StoreIcon,
  MessageSquare,
  Star
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { SeverityBadge } from '@/components/complaints/severity-badge';
import { StatusBadge } from '@/components/complaints/status-badge';
import { SlaBar } from '@/components/complaints/sla-bar';
import { categoryLabel, type Complaint, type ComplaintStatus } from '@/lib/fixtures/complaints';
import { COMPLAINT_SETTINGS } from '@/lib/fixtures/complaints/settings';
import { storeName } from '@/lib/fixtures/stores';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface ComplaintDetailClientProps {
  complaint: Complaint;
  locale: string;
}

const STATUS_FLOW: ComplaintStatus[] = [
  'received',
  'in_review',
  'escalated',
  'resolved',
  'closed'
];

export function ComplaintDetailClient({
  complaint: initial,
  locale
}: ComplaintDetailClientProps) {
  const t = useTranslations('complaints');
  const [complaint, setComplaint] = React.useState(initial);
  const [note, setNote] = React.useState(complaint.resolutionNotes ?? '');

  const handleResolve = () => {
    if (!note.trim()) {
      toast.error(t('detail.noteRequired'));
      return;
    }
    setComplaint((prev) => ({
      ...prev,
      status: 'resolved',
      resolutionNotes: note,
      resolvedAt: new Date().toISOString()
    }));
    toast.success(t('detail.resolved'));
  };

  const handleEscalate = () => {
    setComplaint((prev) => ({
      ...prev,
      status: 'escalated',
      escalatedToBoss: true
    }));
    toast.warning(t('detail.escalated'));
  };

  const handleClose = () => {
    setComplaint((prev) => ({ ...prev, status: 'closed' }));
    toast.success(t('detail.closed'));
  };

  const isActive =
    complaint.status !== 'resolved' &&
    complaint.status !== 'closed';

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Back */}
      <Link
        href="/complaints"
        className="inline-flex items-center gap-2 text-sm text-foreground-soft hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t('detail.back')}
      </Link>

      {/* Header */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl italic text-foreground">
              {complaint.id}
            </h1>
            <SeverityBadge severity={complaint.severity} />
            <StatusBadge status={complaint.status} />
            {complaint.escalatedToBoss && (
              <Badge variant="danger" className="gap-1 text-[10px]">
                <AlertTriangle className="size-3" /> {t('detail.escalatedBoss')}
              </Badge>
            )}
          </div>
          <p className="text-sm text-foreground-soft">
            {t('detail.submittedAt', { at: formatDateTime(complaint.submittedAt, locale) })}
          </p>
        </div>
        {/* Actions */}
        {isActive && (
          <div className="flex flex-wrap gap-2">
            {complaint.status !== 'escalated' && (
              <Button variant="outline" size="sm" onClick={handleEscalate} className="gap-1.5">
                <AlertTriangle className="size-4 text-danger" />
                {t('detail.escalateAction')}
              </Button>
            )}
            <Button
              size="sm"
              onClick={handleResolve}
              className="gap-1.5 bg-success text-white hover:bg-success/90"
            >
              <CheckCircle2 className="size-4" />
              {t('detail.resolveAction')}
            </Button>
          </div>
        )}
        {complaint.status === 'resolved' && (
          <Button variant="outline" size="sm" onClick={handleClose}>
            {t('detail.closeAction')}
          </Button>
        )}
      </header>

      {/* SLA bar */}
      {isActive && (
        <Card>
          <CardContent className="p-4">
            <p className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
              {t('detail.slaLabel', { hours: COMPLAINT_SETTINGS.default_sla_hours })}
            </p>
            <SlaBar complaint={complaint} locale={locale} />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left — meta */}
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-5">
              <MetaRow icon={User} label={t('detail.customer')}>
                <span className="font-medium">{complaint.customerName}</span>
                <span className="block font-mono text-xs text-muted-foreground tabular-nums">
                  {complaint.customerMaskedMobile}
                </span>
              </MetaRow>
              <MetaRow icon={StoreIcon} label={t('detail.store')}>
                {storeName(complaint.storeId)}
              </MetaRow>
              {complaint.staffTargetName && (
                <MetaRow icon={User} label={t('detail.staffTarget')}>
                  {complaint.staffTargetName}
                </MetaRow>
              )}
              {complaint.assignedToStaffName && (
                <MetaRow icon={User} label={t('detail.assignedTo')}>
                  {complaint.assignedToStaffName}
                </MetaRow>
              )}
              <MetaRow icon={MessageSquare} label={t('detail.category')}>
                {categoryLabel(complaint.categoryId)}
              </MetaRow>
            </CardContent>
          </Card>

          {/* Status timeline */}
          <Card>
            <CardContent className="p-5">
              <CardDescription className="mb-3 text-[11px] uppercase tracking-wide">
                {t('detail.progress')}
              </CardDescription>
              <ol className="space-y-2">
                {STATUS_FLOW.map((s, i) => {
                  const currentIdx = STATUS_FLOW.indexOf(complaint.status);
                  const done = i <= currentIdx;
                  return (
                    <li key={s} className="flex items-center gap-2">
                      <div
                        className={cn(
                          'size-2 rounded-full',
                          done ? 'bg-primary' : 'bg-border'
                        )}
                      />
                      <span
                        className={cn(
                          'text-xs',
                          done ? 'text-foreground font-medium' : 'text-muted-foreground'
                        )}
                      >
                        {STATUS_FLOW[i] === 'received' && t('status.received')}
                        {STATUS_FLOW[i] === 'in_review' && t('status.in_review')}
                        {STATUS_FLOW[i] === 'escalated' && t('status.escalated')}
                        {STATUS_FLOW[i] === 'resolved' && t('status.resolved')}
                        {STATUS_FLOW[i] === 'closed' && t('status.closed')}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {/* Satisfaction */}
          {complaint.satisfactionScore != null && (
            <Card>
              <CardContent className="flex items-center gap-3 p-5">
                <Star className="size-5 text-warn" />
                <div>
                  <CardDescription className="text-[11px] uppercase tracking-wide">
                    {t('detail.satisfaction')}
                  </CardDescription>
                  <CardTitle className="font-mono text-2xl tabular-nums">
                    {complaint.satisfactionScore} / 5
                  </CardTitle>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right — description + resolution */}
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-5">
              <CardTitle className="text-base">{t('detail.description')}</CardTitle>
              <p className="whitespace-pre-wrap text-sm text-foreground-soft">
                {complaint.description}
              </p>
            </CardContent>
          </Card>

          {/* Resolution notes */}
          <Card>
            <CardContent className="space-y-3 p-5">
              <CardTitle className="text-base">{t('detail.resolution')}</CardTitle>
              {complaint.status === 'resolved' || complaint.status === 'closed' ? (
                <div className="space-y-2">
                  <p className="whitespace-pre-wrap text-sm text-foreground-soft">
                    {complaint.resolutionNotes ?? '—'}
                  </p>
                  {complaint.resolvedAt && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      <CheckCircle2 className="mr-1 inline size-3.5 text-success" />
                      {formatDateTime(complaint.resolvedAt, locale)}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {t('detail.noteLabel')}
                    </Label>
                    <Textarea
                      rows={4}
                      placeholder={t('detail.notePlaceholder')}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={handleResolve}
                    disabled={!note.trim()}
                    className="gap-1.5 bg-success text-white hover:bg-success/90"
                  >
                    <CheckCircle2 className="size-4" />
                    {t('detail.resolveAction')}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function MetaRow({
  icon: Icon,
  label,
  children
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm">{children}</div>
      </div>
    </div>
  );
}
