'use client';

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
  Store as StoreIcon
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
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
  MOCK_MEMBERS,
  type Member,
  type RfmBucket
} from '@/lib/fixtures/members';
import { STORE_OPTIONS, storeName } from '@/lib/fixtures/stores';
import {
  formatMoneyCents,
  formatDate,
  maskMobile,
  avatarTone,
  initials
} from '@/lib/format';
import { RfmBadge, RFM_BUCKETS } from '@/components/members/rfm-badge';
import { NewMemberDialog } from '@/components/members/new-member-dialog';
import { useRole } from '@/components/members/use-role';
import type { Role } from '@salon-os/shared';
import useSWR from 'swr';
import { isLiveMode, swrApi } from '@/lib/api';

const PAGE_SIZE = 50;

/** Backend member shape → fixture Member shape (live demo mode). */
type ApiMember = {
  id: string;
  name: string;
  mobile: string;
  gender: string | null;
  store_id: string | null;
  balance_cents: number | string;
  points: number | string;
  rfm_bucket: string | null;
  joined_at: string | null;
};
function apiToMember(m: ApiMember): Member {
  return {
    id: m.id,
    name: m.name,
    mobile: m.mobile,
    gender: (m.gender as Member['gender']) ?? 'other',
    birthday: null,
    storeId: m.store_id ?? '',
    staffName: '',
    balanceCents: Number(m.balance_cents) || 0,
    consumeCount: 0,
    lastVisit: m.joined_at,
    daysAway: 0,
    daysTo: 0,
    rfmBucket: (m.rfm_bucket as RfmBucket) ?? 'New',
    joinedAt: m.joined_at ?? '',
    tags: [],
    points: Number(m.points) || 0
  };
}

/** Max balance in fixtures — sets slider upper bound. Kept as a constant so
 *  the derived "$X,XXX+" marker doesn't recompute on every render. */
const MAX_BALANCE_CENTS = MOCK_MEMBERS.reduce(
  (m, r) => (r.balanceCents > m ? r.balanceCents : m),
  0
);

export default function MembersPage() {
  const t = useTranslations('members');
  const tCols = useTranslations('members.columns');
  const locale = useLocale();
  const role = useRole();

  const [storeFilter, setStoreFilter] = React.useState<string>('all');
  const [bucketFilter, setBucketFilter] = React.useState<Set<RfmBucket>>(new Set());
  const [minBalance, setMinBalance] = React.useState<number>(0); // in cents
  const [searchRaw, setSearchRaw] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);

  // Live demo: pull members from the self-hosted backend when logged in via the
  // demo entry; otherwise fall back to the static sample fixtures.
  const live = isLiveMode();
  const { data: liveResp, mutate: mutateMembers } = useSWR<{ data: ApiMember[] }>(
    live ? '/members' : null,
    swrApi
  );
  const allMembers = liveResp?.data ? liveResp.data.map(apiToMember) : MOCK_MEMBERS;

  // debounce 250ms
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(searchRaw.trim().toLowerCase()), 250);
    return () => clearTimeout(id);
  }, [searchRaw]);

  // re-set page=1 when filter changes
  React.useEffect(() => {
    setPage(1);
  }, [storeFilter, bucketFilter, minBalance, search]);

  const filtered = React.useMemo(() => {
    return allMembers.filter((m) => {
      if (storeFilter !== 'all' && m.storeId !== storeFilter) return false;
      if (bucketFilter.size > 0 && !bucketFilter.has(m.rfmBucket)) return false;
      if (m.balanceCents < minBalance) return false;
      if (search) {
        const digits = m.mobile.replace(/\D/g, '');
        const needle = search.replace(/\D/g, '');
        if (
          !m.name.toLowerCase().includes(search) &&
          (!needle || !digits.includes(needle)) &&
          !m.id.toLowerCase().includes(search)
        )
          return false;
      }
      return true;
    }).sort((a, b) => b.balanceCents - a.balanceCents);
  }, [allMembers, storeFilter, bucketFilter, minBalance, search]);

  const visible = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = visible.length < filtered.length;

  const toggleBucket = (b: RfmBucket) => {
    setBucketFilter((prev) => {
      const next = new Set(prev);
      if (next.has(b)) next.delete(b);
      else next.add(b);
      return next;
    });
  };

  const clearFilters = () => {
    setStoreFilter('all');
    setBucketFilter(new Set());
    setMinBalance(0);
    setSearchRaw('');
  };

  const hasActiveFilter =
    storeFilter !== 'all' ||
    bucketFilter.size > 0 ||
    minBalance > 0 ||
    search.length > 0;

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {t('title')}
          </h1>
          <p className="text-sm text-foreground-soft">
            {t('total', { total: filtered.length })}
          </p>
        </div>
        <NewMemberDialog onCreated={() => mutateMembers()} />
      </header>

      {/* Filter bar */}
      <Card>
        <CardContent className="space-y-4 p-4 lg:p-6">
          <div className="grid gap-4 lg:grid-cols-[260px_260px_1fr]">
            {/* Store */}
            <div className="space-y-2">
              <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('primaryStore')}
              </Label>
              <Select value={storeFilter} onValueChange={setStoreFilter}>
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
            {/* Balance slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {t('minBalance')}
                </Label>
                <span className="font-mono text-xs tabular-nums text-foreground-soft">
                  {formatMoneyCents(minBalance)}
                </span>
              </div>
              <Slider
                min={0}
                max={MAX_BALANCE_CENTS}
                step={50_00}
                value={[minBalance]}
                onValueChange={(v) => setMinBalance(v[0] ?? 0)}
                className="mt-3"
              />
            </div>
            {/* Search */}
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

          {/* RFM chip filter */}
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
              RFM
            </Label>
            {RFM_BUCKETS.map((b) => {
              const active = bucketFilter.has(b);
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => toggleBucket(b)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-surface/60 text-foreground-soft hover:border-border-strong'
                  )}
                >
                  {t(`rfm.${b}` as 'rfm.Champion')}
                </button>
              );
            })}
            {hasActiveFilter && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="ml-auto gap-1.5 text-xs"
              >
                <X className="size-3.5" />
                {t('clearFilters')}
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
                <TableHead className="w-[260px]">{tCols('name')}</TableHead>
                <TableHead className="w-[150px] font-mono">{tCols('mobile')}</TableHead>
                <TableHead>{tCols('store')}</TableHead>
                <TableHead className="w-[150px] text-right">{tCols('balance')}</TableHead>
                <TableHead className="w-[110px] text-right">{tCols('consume')}</TableHead>
                <TableHead className="w-[130px]">{tCols('lastVisit')}</TableHead>
                <TableHead className="w-[130px]">{tCols('rfm')}</TableHead>
                <TableHead className="w-[72px] text-right">
                  <span className="sr-only">{tCols('action')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    {t('empty')}
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((m) => (
                  <MemberRow key={m.id} member={m} role={role} locale={locale} />
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Cards — mobile */}
      <div className="grid gap-3 md:hidden">
        {visible.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {t('empty')}
            </CardContent>
          </Card>
        ) : (
          visible.map((m) => (
            <MemberCard key={m.id} member={m} role={role} locale={locale} />
          ))
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2">
        <p className="text-xs text-muted-foreground tabular-nums">
          {t('loaded', { count: visible.length })} · {t('total', { total: filtered.length })}
        </p>
        {hasMore && (
          <Button variant="outline" onClick={() => setPage((p) => p + 1)}>
            {t('loadMore')}
          </Button>
        )}
      </div>
    </div>
  );
}

// ─── Row (desktop) ─────────────────────────────────────────────────────────

function MemberRow({
  member,
  role,
  locale
}: {
  member: Member;
  role: Role;
  locale: string;
}) {
  const t = useTranslations('members');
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
              {member.id} · {t('joined', { date: formatDate(member.joinedAt, locale) })}
            </p>
          </div>
        </Link>
      </TableCell>
      <TableCell className="font-mono text-sm tabular-nums">
        {maskMobile(member.mobile, role)}
      </TableCell>
      <TableCell className="text-sm text-foreground-soft">
        <div className="flex items-center gap-1.5">
          <StoreIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{storeName(member.storeId)}</span>
        </div>
      </TableCell>
      <TableCell className="text-right font-mono tabular-nums">
        <span className={member.balanceCents > 0 ? 'text-foreground' : 'text-muted-foreground'}>
          {formatMoneyCents(member.balanceCents)}
        </span>
      </TableCell>
      <TableCell className="text-right font-mono tabular-nums">
        {member.consumeCount}
      </TableCell>
      <TableCell>
        <div className="flex flex-col">
          <span className="text-sm">{formatDate(member.lastVisit, locale)}</span>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {t('daysAway', { days: member.daysAway })}
          </span>
        </div>
      </TableCell>
      <TableCell>
        <RfmBadge bucket={member.rfmBucket} />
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

// ─── Card (mobile) ─────────────────────────────────────────────────────────

function MemberCard({
  member,
  role,
  locale
}: {
  member: Member;
  role: Role;
  locale: string;
}) {
  const t = useTranslations('members');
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
                  {maskMobile(member.mobile, role)}
                </p>
              </div>
              <RfmBadge bucket={member.rfmBucket} />
            </div>
            <div className="flex items-center justify-between text-xs text-foreground-soft">
              <span className="truncate">{storeName(member.storeId)}</span>
              <span>{formatDate(member.lastVisit, locale)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-border/60 pt-2">
              <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t('columns.balance')}
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums">
                {formatMoneyCents(member.balanceCents)}
              </span>
            </div>
            {member.daysTo <= 14 && (
              <Badge variant="outline" className="text-[10px]">
                {t('birthdaySoon', { days: member.daysTo })}
              </Badge>
            )}
          </div>
        </Link>
      </CardContent>
    </Card>
  );
}
