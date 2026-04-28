'use client';

/**
 * Salon OS · Members list — D2 live wire-up.
 *
 * Replaces the A3 `MOCK_MEMBERS` fixture with the live `/api/members` endpoint.
 * The previous fixture-rich UI had store-filter / RFM-chip / balance-slider
 * controls that relied on fields the v1 backend does not yet surface
 * (`rfmBucket`, `balanceCents`, `consumeCount`, `daysAway`, `daysTo`). Rather
 * than ship a half-wired UI, D2 drops those controls and keeps the core trio
 * the contract mandates:
 *
 *   - search input (name / phone / id — server-side via `?q=`)
 *   - pagination (server-side via `?page=&limit=`)
 *   - table (id / name / phone / last visit / total spent / join date)
 *
 * The removed widgets are not deleted — they move back in during Phase 3 once
 * the backend exposes RFM / balance / visits. See CLAUDE.md "no premature
 * deletion" — the originals remain in the git history at the same path; the
 * RFM/balance fixture helpers still live in `web/src/lib/fixtures/members.ts`
 * for the member-detail page (follow-up).
 *
 * Loading / error / empty states mirror D1's `use-stats` pattern:
 *   - `isPending` on first load → skeleton rows (8).
 *   - `isError`              → inline error card with retry hint.
 *   - `data.items.length === 0` → empty-state card.
 *   - `placeholderData: keepPreviousData` in the hook avoids re-rendering the
 *     skeleton between page changes; the table just swaps content.
 */

import * as React from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  Search,
  X,
  Wallet,
  Coins,
  Tags as TagsIcon,
  MoreHorizontal,
  Eye,
  ChevronLeft,
  ChevronRight,
  AlertTriangle
} from 'lucide-react';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import {
  formatMoneyCents,
  formatDate,
  maskMobile,
  avatarTone,
  initials
} from '@/lib/format';
import { NewMemberDialog } from '@/components/members/new-member-dialog';
import { useRole } from '@/components/members/use-role';
import type { Role } from '@salon-os/shared';
import { useMembers, type MemberRow } from '@/hooks/use-members';

const PAGE_SIZE = 20;

export default function MembersPage() {
  const t = useTranslations('members');
  const tCols = useTranslations('members.columns');
  const tState = useTranslations('members.state');
  const locale = useLocale();
  const role = useRole();

  const [searchRaw, setSearchRaw] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);

  // Debounce 250ms — same convention as the fixture-era UI.
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(searchRaw.trim()), 250);
    return () => clearTimeout(id);
  }, [searchRaw]);

  // Reset to first page when the search string changes; stale page numbers
  // would land users on empty pages of a new filter.
  React.useEffect(() => {
    setPage(1);
  }, [search]);

  const query = useMembers({ q: search || undefined, page, limit: PAGE_SIZE });

  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];
  const totalPages = total === 0 ? 1 : Math.ceil(total / PAGE_SIZE);
  const hasActiveFilter = search.length > 0;

  const clearFilters = () => {
    setSearchRaw('');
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
            {t('total', { total })}
          </p>
        </div>
        <NewMemberDialog onCreated={() => query.refetch()} />
      </header>

      {/* Filter bar — search only in D2. Store/RFM/balance controls return in
          Phase 3 once the backend surfaces those aggregates. */}
      <Card>
        <CardContent className="space-y-4 p-4 lg:p-6">
          <div className="grid gap-4">
            <div className="space-y-2">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('searchShort')}
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  className="pl-9"
                  placeholder={t('search')}
                  value={searchRaw}
                  onChange={(e) => setSearchRaw(e.target.value)}
                />
              </div>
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
                {t('clearFilters')}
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

      {/* Table — desktop */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[280px]">{tCols('name')}</TableHead>
                <TableHead className="w-[160px] font-mono">{tCols('mobile')}</TableHead>
                <TableHead className="w-[150px]">{tCols('lastVisit')}</TableHead>
                <TableHead className="w-[150px]">{tCols('joinDate')}</TableHead>
                <TableHead className="w-[160px] text-right">{tCols('totalSpent')}</TableHead>
                <TableHead className="w-[72px] text-right">
                  <span className="sr-only">{tCols('action')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.isPending ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <SkeletonRow key={i} />
                ))
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="h-32 text-center text-muted-foreground"
                  >
                    {hasActiveFilter ? t('empty') : tState('empty')}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((m) => (
                  <LiveMemberRow
                    key={m.id}
                    member={m}
                    role={role}
                    locale={locale}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Cards — mobile */}
      <div className="grid gap-3 md:hidden">
        {query.isPending ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="h-24 animate-pulse p-4" />
            </Card>
          ))
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {hasActiveFilter ? t('empty') : tState('empty')}
            </CardContent>
          </Card>
        ) : (
          items.map((m) => (
            <LiveMemberCard key={m.id} member={m} role={role} locale={locale} />
          ))
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2">
        <p className="text-xs text-muted-foreground tabular-nums">
          {t('loaded', { count: items.length })} · {t('total', { total })}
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

// ─── Row (desktop) ─────────────────────────────────────────────────────────

function LiveMemberRow({
  member,
  role,
  locale
}: {
  member: MemberRow;
  role: Role;
  locale: string;
}) {
  const t = useTranslations('members');
  const phoneDisplay = member.phone ? maskMobile(member.phone, role) : '—';
  const joinLabel = member.join_date
    ? t('joined', { date: formatDate(member.join_date, locale) })
    : '';
  return (
    <TableRow className="group cursor-pointer">
      <TableCell>
        <Link
          href={`/members/${member.id}`}
          className="flex items-center gap-3 group-hover:text-primary"
        >
          <Avatar className="size-9">
            <AvatarFallback className={cn('text-xs', avatarTone(member.id))}>
              {initials(member.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-medium">{member.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {member.id}
              {joinLabel ? ` · ${joinLabel}` : ''}
            </p>
          </div>
        </Link>
      </TableCell>
      <TableCell className="font-mono text-sm tabular-nums">
        {phoneDisplay}
      </TableCell>
      <TableCell className="text-sm">
        {member.last_visit_date ? formatDate(member.last_visit_date, locale) : '—'}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {member.join_date ? formatDate(member.join_date, locale) : '—'}
      </TableCell>
      <TableCell className="text-right font-mono tabular-nums">
        {formatMoneyCents(Number(member.total_spent_cents))}
      </TableCell>
      <TableCell className="text-right">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8">
              <MoreHorizontal className="size-4" />
              <span className="sr-only">{t('action')}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href={`/members/${member.id}`} className="gap-2">
                <Eye className="size-4" /> {t('viewDetail')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={`/members/${member.id}#card`} className="gap-2">
                <Wallet className="size-4" /> {t('topup')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`/members/${member.id}#tags`} className="gap-2">
                <TagsIcon className="size-4" /> {t('tag')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`/members/${member.id}#points`} className="gap-2">
                <Coins className="size-4" /> {t('adjustPoints')}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

function SkeletonRow() {
  return (
    <TableRow>
      <TableCell colSpan={6}>
        <div className="h-9 animate-pulse rounded bg-muted/60" />
      </TableCell>
    </TableRow>
  );
}

// ─── Card (mobile) ─────────────────────────────────────────────────────────

function LiveMemberCard({
  member,
  role,
  locale
}: {
  member: MemberRow;
  role: Role;
  locale: string;
}) {
  const t = useTranslations('members');
  const phoneDisplay = member.phone ? maskMobile(member.phone, role) : '—';
  return (
    <Card>
      <CardContent className="p-4">
        <Link href={`/members/${member.id}`} className="flex items-start gap-3">
          <Avatar className="size-11">
            <AvatarFallback className={cn('text-sm', avatarTone(member.id))}>
              {initials(member.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{member.name}</p>
                <p className="truncate font-mono text-xs text-muted-foreground tabular-nums">
                  {phoneDisplay}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-foreground-soft">
              <span className="truncate">{member.id}</span>
              <span>
                {member.last_visit_date
                  ? formatDate(member.last_visit_date, locale)
                  : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-border/60 pt-2">
              <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('columns.totalSpent')}
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums">
                {formatMoneyCents(Number(member.total_spent_cents))}
              </span>
            </div>
          </div>
        </Link>
      </CardContent>
    </Card>
  );
}
