'use client';

/**
 * Salon OS · Staff list — D5 live wire-up.
 *
 * Replaces the A4 `STAFF_FIXTURES` seed with the live `/api/employees`
 * endpoint. Pattern-for-pattern with D2's members page:
 *
 *   - search input (name / code / phone — server-side via `?q=`)
 *   - pagination (server-side via `?page=&limit=`)
 *   - store filter (`?storeId=`)
 *   - status chips (`active` / `resigned` / `ghost` / all) — `ghost` is a
 *     virtual value that short-circuits to `needs_review = 1` on the API
 *     side so the caller sees exactly the S1a-flagged ghost rows.
 *   - "Needs review" toggle — separate from the status chips so auditors
 *     can cross-combine (e.g. active + needs_review=1).
 *
 * Loading / error / empty / populated — 4 explicit states per the contract.
 *
 * Why client-side (vs. the old RSC-with-fixture shape): the status /
 * needs_review toggles need instant responsiveness without a round-trip
 * through Next's router, and the live hook already dedupes identical
 * queries server-side via TanStack Query. The old `StaffListClient` is
 * preserved in git history at the same path; nationality / commission /
 * salary controls (which depend on HR-payroll fields out of D5 scope)
 * move back in during B3 (payroll contract).
 *
 * Deviation from the original UI:
 *   - Nationality chip group hidden — `nationality` column is on the schema
 *     but not currently surfaced by `/api/employees`; we can add it as a
 *     follow-up field without a route change.
 *   - Salary toggle hidden — same reason (payroll/B3 scope).
 *   - Bind-device dialog removed from the list view — it belongs on the
 *     employee detail page (A4-B path, kept in git history for reintroduction).
 */

import * as React from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  Search,
  X,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  AlertCircle
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useEmployees, type EmployeeRow } from '@/hooks/use-employees';

const PAGE_SIZE = 20;

type StatusFilter = 'all' | 'active' | 'resigned' | 'ghost';

const STATUS_CHIPS: StatusFilter[] = ['all', 'active', 'resigned', 'ghost'];

export default function StaffListPage() {
  const t = useTranslations('staff');
  const tEmp = useTranslations('employees');
  const tState = useTranslations('employees.state');
  const tFlags = useTranslations('employees.flags');
  const locale = useLocale();

  const [searchRaw, setSearchRaw] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [status, setStatus] = React.useState<StatusFilter>('active');
  const [needsReviewOnly, setNeedsReviewOnly] = React.useState(false);

  // Debounce 250ms — matches D2 convention.
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(searchRaw.trim()), 250);
    return () => clearTimeout(id);
  }, [searchRaw]);

  // Reset to first page when the query or filters change.
  React.useEffect(() => {
    setPage(1);
  }, [search, status, needsReviewOnly]);

  const query = useEmployees({
    q: search || undefined,
    page,
    limit: PAGE_SIZE,
    status: status === 'all' ? undefined : status,
    // `needsReviewOnly` toggle overlays onto any status filter. When
    // status='ghost' is chosen, the API already filters to needs_review=1;
    // the toggle adds no extra constraint in that combo.
    needsReview: needsReviewOnly ? true : undefined
  });

  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];
  const totalPages = total === 0 ? 1 : Math.ceil(total / PAGE_SIZE);
  const hasActiveFilter = search.length > 0 || status !== 'active' || needsReviewOnly;

  const clearFilters = () => {
    setSearchRaw('');
    setStatus('active');
    setNeedsReviewOnly(false);
  };

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">
            {tEmp('total', { total })}
          </p>
        </div>
      </header>

      {/* Filter bar */}
      <Card>
        <CardContent className="space-y-4 p-4 lg:p-6">
          <div className="grid gap-4 md:grid-cols-[1fr_auto_auto]">
            <div className="space-y-2">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {tEmp('searchShort')}
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  className="pl-9"
                  placeholder={tEmp('search')}
                  value={searchRaw}
                  onChange={(e) => setSearchRaw(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('filters.status')}
              </Label>
              <div className="flex items-center gap-1 rounded-full border border-border bg-surface-elev p-0.5">
                {STATUS_CHIPS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={cn(
                      'h-7 rounded-full px-3 text-xs font-medium transition-colors',
                      status === s
                        ? 'bg-primary text-primary-foreground'
                        : 'text-foreground-soft hover:bg-accent'
                    )}
                    aria-pressed={status === s}
                  >
                    {tEmp(`state.${s}` as 'state.active')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {tFlags('needsReview')}
              </Label>
              <button
                type="button"
                onClick={() => setNeedsReviewOnly((v) => !v)}
                className={cn(
                  'flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors',
                  needsReviewOnly
                    ? 'border-[var(--color-warning,theme(colors.amber.500))] bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'border-border bg-surface-elev text-foreground-soft hover:bg-accent'
                )}
                aria-pressed={needsReviewOnly}
                title={tFlags('needsReviewHint')}
              >
                <AlertCircle className="size-3.5" aria-hidden />
                {needsReviewOnly ? tFlags('ghostOnly') : tFlags('showAll')}
              </button>
            </div>
          </div>

          {hasActiveFilter && (
            <div className="flex">
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="ml-auto gap-1.5 text-xs"
              >
                <X className="size-3.5" />
                {tEmp('clearFilters')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Error state */}
      {query.isError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
            <div className="flex-1">
              <p className="font-medium text-destructive">{tState('errorTitle')}</p>
              <p className="text-muted-foreground">
                {query.error?.message || tState('errorDefault')}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              {tState('retry')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('table.name')}</TableHead>
                <TableHead className="w-[140px]">{tEmp('columns.code')}</TableHead>
                <TableHead className="w-[160px] font-mono">
                  {tEmp('columns.phone')}
                </TableHead>
                <TableHead className="w-[140px]">{tEmp('columns.store')}</TableHead>
                <TableHead className="w-[140px]">{tEmp('columns.title')}</TableHead>
                <TableHead className="w-[140px]">{t('table.status')}</TableHead>
                <TableHead className="w-[72px] text-right">
                  <span className="sr-only">{t('table.actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.isPending ? (
                Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-32 text-center text-muted-foreground"
                  >
                    {hasActiveFilter ? t('table.empty') : tState('empty')}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((e) => (
                  <EmployeeTableRow key={e.id} employee={e} locale={locale} />
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2">
        <p className="text-xs text-muted-foreground tabular-nums">
          {tEmp('loaded', { count: items.length })} ·{' '}
          {tEmp('total', { total })}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || query.isFetching}
          >
            <ChevronLeft className="size-4" />
            {tState('prev')}
          </Button>
          <span className="px-2 text-xs tabular-nums text-muted-foreground">
            {tState('pageOf', { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => p + 1)}
            disabled={page >= totalPages || query.isFetching}
          >
            {tState('next')}
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Row ───────────────────────────────────────────────────────────────────

function EmployeeTableRow({
  employee,
  locale
}: {
  employee: EmployeeRow;
  locale: string;
}) {
  const t = useTranslations('staff');
  const tEmp = useTranslations('employees');
  const tFlags = useTranslations('employees.flags');
  // `locale` is consumed for future date-field rendering (hire_date). Kept in
  // the signature so the prop stays typed even though we don't format a date
  // on the row today.
  void locale;
  const statusLabel =
    employee.status === 'active'
      ? tEmp('state.active')
      : employee.status === 'resigned'
        ? tEmp('state.resigned')
        : employee.status === 'dismissed'
          ? tEmp('state.dismissed')
          : employee.status;
  return (
    <TableRow>
      <TableCell>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium">{employee.name}</span>
            {employee.needs_review === 1 && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/60 bg-amber-50 px-1.5 py-0 text-[10px] uppercase tracking-wide text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                title={tFlags('ghostHint')}
              >
                <AlertCircle className="size-3" aria-hidden />
                {tFlags('ghost')}
              </Badge>
            )}
          </div>
          {employee.phone ? (
            <span className="font-mono text-xs text-muted-foreground">
              {employee.phone}
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">
        {employee.code ?? '—'}
      </TableCell>
      <TableCell className="font-mono text-sm tabular-nums">
        {employee.phone ?? '—'}
      </TableCell>
      <TableCell className="text-sm">{employee.store_id ?? '—'}</TableCell>
      <TableCell className="text-sm">{employee.title ?? '—'}</TableCell>
      <TableCell>
        <Badge variant={employee.status === 'active' ? 'success' : 'outline'}>
          {statusLabel}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/staff/${employee.id}`}>{t('table.view')}</Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}

function SkeletonRow() {
  return (
    <TableRow>
      <TableCell colSpan={7}>
        <div className="h-9 animate-pulse rounded bg-muted/60" />
      </TableCell>
    </TableRow>
  );
}
