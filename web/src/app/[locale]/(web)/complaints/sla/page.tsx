'use client';

import * as React from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  TrendingDown
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { SeverityBadge } from '@/components/complaints/severity-badge';
import { StatusBadge } from '@/components/complaints/status-badge';
import { SlaBar } from '@/components/complaints/sla-bar';
import { MOCK_COMPLAINTS, categoryLabel } from '@/lib/fixtures/complaints';
import { COMPLAINT_SETTINGS } from '@/lib/fixtures/complaints/settings';
import { storeName } from '@/lib/fixtures/stores';
import { formatDateTime } from '@/lib/format';

export default function SlaKanbanPage() {
  const t = useTranslations('complaints.slaPage');
  const locale = useLocale();

  const active = MOCK_COMPLAINTS.filter(
    (c) => c.status !== 'resolved' && c.status !== 'closed'
  );

  const breached = active.filter((c) => c.slaBreached);
  const critical = active.filter((c) => !c.slaBreached && c.severity === 'P0');
  const normal = active.filter((c) => !c.slaBreached && c.severity !== 'P0');

  const resolvedToday = MOCK_COMPLAINTS.filter(
    (c) =>
      (c.status === 'resolved' || c.status === 'closed') &&
      c.resolvedAt &&
      new Date(c.resolvedAt) > new Date('2026-04-22T00:00:00+08:00')
  );

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
          {t('title')}
        </h1>
        <p className="text-sm text-foreground-soft">
          {t('subtitle', { hours: COMPLAINT_SETTINGS.default_sla_hours })}
        </p>
      </header>

      {/* Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<AlertTriangle className="size-5 text-danger" />}
          label={t('kpi.breached')}
          value={breached.length}
          danger={breached.length > 0}
        />
        <StatCard
          icon={<Clock className="size-5 text-warn" />}
          label={t('kpi.active')}
          value={active.length}
        />
        <StatCard
          icon={<TrendingDown className="size-5 text-primary" />}
          label={t('kpi.p0')}
          value={active.filter((c) => c.severity === 'P0').length}
          danger={active.some((c) => c.severity === 'P0')}
        />
        <StatCard
          icon={<CheckCircle2 className="size-5 text-success" />}
          label={t('kpi.resolvedToday')}
          value={resolvedToday.length}
        />
      </div>

      {/* SLA Breached */}
      {breached.length > 0 && (
        <Section
          title={t('section.breached')}
          count={breached.length}
          danger
        >
          <SlaTable complaints={breached} locale={locale} />
        </Section>
      )}

      {/* P0 Critical */}
      {critical.length > 0 && (
        <Section title={t('section.critical')} count={critical.length} danger>
          <SlaTable complaints={critical} locale={locale} />
        </Section>
      )}

      {/* Normal active */}
      {normal.length > 0 && (
        <Section title={t('section.active')} count={normal.length}>
          <SlaTable complaints={normal} locale={locale} />
        </Section>
      )}

      {active.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <CheckCircle2 className="size-8 text-success/60" />
            <p className="font-medium">{t('allClear')}</p>
            <p className="text-sm text-muted-foreground">{t('allClearHint')}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  danger
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  danger?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        {icon}
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
          <p
            className={`font-mono text-2xl font-semibold tabular-nums ${
              danger && value > 0 ? 'text-danger' : 'text-foreground'
            }`}
          >
            {value}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  count,
  danger,
  children
}: {
  title: string;
  count: number;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Badge variant={danger ? 'danger' : 'outline'} className="text-[10px]">
          {count}
        </Badge>
      </div>
      {children}
    </section>
  );
}

function SlaTable({
  complaints,
  locale
}: {
  complaints: typeof MOCK_COMPLAINTS;
  locale: string;
}) {
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[120px]">ID</TableHead>
              <TableHead>类别</TableHead>
              <TableHead>门店</TableHead>
              <TableHead className="w-[60px]">级别</TableHead>
              <TableHead className="w-[90px]">状态</TableHead>
              <TableHead className="w-[220px]">SLA 进度</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {complaints.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-mono text-xs tabular-nums">{c.id}</TableCell>
                <TableCell className="text-sm">{categoryLabel(c.categoryId)}</TableCell>
                <TableCell className="text-sm text-foreground-soft">{storeName(c.storeId)}</TableCell>
                <TableCell><SeverityBadge severity={c.severity} /></TableCell>
                <TableCell><StatusBadge status={c.status} /></TableCell>
                <TableCell>
                  <SlaBar complaint={c} locale={locale} />
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="sm" asChild className="text-xs">
                    <Link href={`/complaints/${c.id}`}>处理</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
