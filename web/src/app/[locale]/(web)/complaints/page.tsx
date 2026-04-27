'use client';

import * as React from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  Search,
  X,
  Filter
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import { SeverityBadge } from '@/components/complaints/severity-badge';
import { StatusBadge } from '@/components/complaints/status-badge';
import { SlaBar } from '@/components/complaints/sla-bar';
import { MOCK_COMPLAINTS, COMPLAINT_CATEGORIES, categoryLabel } from '@/lib/fixtures/complaints';
import { STORE_OPTIONS, storeName } from '@/lib/fixtures/stores';
import { formatDateTime } from '@/lib/format';
import type { ComplaintSeverity, ComplaintStatus } from '@/lib/fixtures/complaints';

const ALL_SEVERITIES: ComplaintSeverity[] = ['P0', 'P1', 'P2', 'P3'];
const ALL_STATUSES: ComplaintStatus[] = ['received', 'in_review', 'escalated', 'resolved', 'closed'];

const STATUS_LABELS: Record<ComplaintStatus, string> = {
  received: '已收到',
  in_review: '处理中',
  escalated: '已升级',
  resolved: '已解决',
  closed: '已关闭'
};

export default function ComplaintsPage() {
  const t = useTranslations('complaints');
  const locale = useLocale();

  const [search, setSearch] = React.useState('');
  const [storeFilter, setStoreFilter] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [severityFilter, setSeverityFilter] = React.useState('all');
  const [categoryFilter, setCategoryFilter] = React.useState('all');

  const filtered = React.useMemo(() => {
    return MOCK_COMPLAINTS.filter((c) => {
      if (storeFilter !== 'all' && c.storeId !== storeFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (severityFilter !== 'all' && c.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && c.categoryId !== categoryFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !c.id.toLowerCase().includes(q) &&
          !c.customerName.toLowerCase().includes(q) &&
          !c.description.toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [search, storeFilter, statusFilter, severityFilter, categoryFilter]);

  const hasFilter =
    search || storeFilter !== 'all' || statusFilter !== 'all' ||
    severityFilter !== 'all' || categoryFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setStoreFilter('all');
    setStatusFilter('all');
    setSeverityFilter('all');
    setCategoryFilter('all');
  };

  const p0Count = MOCK_COMPLAINTS.filter((c) => c.severity === 'P0' && c.status !== 'closed' && c.status !== 'resolved').length;
  const escalatedCount = MOCK_COMPLAINTS.filter((c) => c.status === 'escalated').length;
  const breachedCount = MOCK_COMPLAINTS.filter((c) => c.slaBreached && c.status !== 'closed' && c.status !== 'resolved').length;

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">
            {t('subtitle', { total: MOCK_COMPLAINTS.length })}
          </p>
        </div>
        <div className="flex gap-2">
          {p0Count > 0 && (
            <Badge variant="danger" className="gap-1">
              P0 × {p0Count}
            </Badge>
          )}
          {escalatedCount > 0 && (
            <Badge variant="danger" className="gap-1">
              {t('escalated')} × {escalatedCount}
            </Badge>
          )}
          {breachedCount > 0 && (
            <Badge variant="default" className="gap-1 bg-warn/10 text-warn border-warn/30">
              {t('slaBreached')} × {breachedCount}
            </Badge>
          )}
        </div>
      </header>

      {/* Filters */}
      <Card>
        <CardContent className="space-y-4 p-4 lg:p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('filter.store')}
              </Label>
              <Select value={storeFilter} onValueChange={setStoreFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filter.allStores')}</SelectItem>
                  {STORE_OPTIONS.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('filter.status')}
              </Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filter.all')}</SelectItem>
                  {ALL_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('filter.severity')}
              </Label>
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filter.all')}</SelectItem>
                  {ALL_SEVERITIES.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('filter.category')}
              </Label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('filter.all')}</SelectItem>
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                className="pl-9"
                placeholder={t('filter.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1.5 text-xs">
                <X className="size-3.5" />
                {t('filter.clear')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Table — desktop */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[130px]">{t('col.id')}</TableHead>
                <TableHead>{t('col.category')}</TableHead>
                <TableHead>{t('col.store')}</TableHead>
                <TableHead>{t('col.customer')}</TableHead>
                <TableHead className="w-[80px]">{t('col.severity')}</TableHead>
                <TableHead className="w-[100px]">{t('col.status')}</TableHead>
                <TableHead className="w-[180px]">{t('col.sla')}</TableHead>
                <TableHead>{t('col.submittedAt')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                    {t('empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((c) => (
                  <TableRow key={c.id} className="group">
                    <TableCell className="font-mono text-xs tabular-nums">{c.id}</TableCell>
                    <TableCell className="text-sm">{categoryLabel(c.categoryId)}</TableCell>
                    <TableCell className="text-sm text-foreground-soft">{storeName(c.storeId)}</TableCell>
                    <TableCell className="text-sm">{c.customerName}</TableCell>
                    <TableCell><SeverityBadge severity={c.severity} /></TableCell>
                    <TableCell><StatusBadge status={c.status} /></TableCell>
                    <TableCell>
                      {c.status !== 'resolved' && c.status !== 'closed' && (
                        <SlaBar complaint={c} locale={locale} />
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-foreground-soft tabular-nums">
                      {formatDateTime(c.submittedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" asChild className="text-xs">
                        <Link href={`/complaints/${c.id}`}>{t('view')}</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Cards — mobile */}
      <div className="grid gap-3 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {t('empty')}
            </CardContent>
          </Card>
        ) : (
          filtered.map((c) => (
            <Link key={c.id} href={`/complaints/${c.id}`}>
              <Card className="transition-shadow hover:shadow-md">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-muted-foreground">{c.id}</p>
                      <p className="mt-0.5 font-medium text-sm">{categoryLabel(c.categoryId)}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <SeverityBadge severity={c.severity} />
                      <StatusBadge status={c.status} />
                    </div>
                  </div>
                  <p className="line-clamp-2 text-sm text-foreground-soft">{c.description}</p>
                  {c.status !== 'resolved' && c.status !== 'closed' && (
                    <SlaBar complaint={c} locale={locale} />
                  )}
                  <div className="flex items-center justify-between border-t border-border/50 pt-2 text-xs text-muted-foreground">
                    <span>{storeName(c.storeId)}</span>
                    <span className="tabular-nums">{formatDateTime(c.submittedAt, locale)}</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
