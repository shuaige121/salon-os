'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Wallet,
  Coins,
  Tags as TagsIcon,
  Phone,
  Cake,
  Store as StoreIcon,
  User as UserIcon,
  CalendarDays,
  Plus,
  Lock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/ui/tabs';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import {
  getCardTxns,
  getCountCards,
  getConsumeOrders,
  getPointsLedger,
  type Member,
  type CardTxn,
  type CountCard,
  type ConsumeOrder,
  type PointsLedgerRow
} from '@/lib/fixtures/members';
import { storeName } from '@/lib/fixtures/stores';
import {
  formatMoneyCents,
  formatDate,
  formatDateTime,
  maskMobile,
  canSeeConsumptionHistory,
  canSeeLTV,
  avatarTone,
  initials
} from '@/lib/format';
import { RfmBadge } from '@/components/members/rfm-badge';
import { TopupDialog } from '@/components/members/topup-dialog';
import { PointsDialog } from '@/components/members/points-dialog';
import { TagSheet } from '@/components/members/tag-sheet';
import { useRole } from '@/components/members/use-role';

/**
 * Member detail — A3.
 *
 * Left column is the identity card. Right column is a tab switcher with
 * 5 tabs (card money / count card / orders / points / tags). Top action bar
 * exposes `TopupDialog`, `PointsDialog`, and `TagSheet` so the heavy actions
 * are reachable without scrolling into the right column.
 *
 * All mutations are UI-only optimistic updates. Real API in Phase 3 (C8).
 */
export function MemberDetailClient({
  member,
  locale
}: {
  member: Member;
  locale: string;
}) {
  const t = useTranslations('members');
  const role = useRole();

  // Optimistic state — seeded from fixture, mutated via dialogs.
  const [balanceCents, setBalanceCents] = React.useState(member.balanceCents);
  const [points, setPoints] = React.useState(member.points);
  const [tags, setTags] = React.useState<string[]>(member.tags);
  const [cardTxns, setCardTxns] = React.useState<CardTxn[]>(() => getCardTxns(member.id));
  const [pointsLedger, setPointsLedger] = React.useState<PointsLedgerRow[]>(() =>
    getPointsLedger(member.id)
  );

  const countCards = React.useMemo(() => getCountCards(member.id), [member.id]);
  const orders = React.useMemo(() => getConsumeOrders(member.id), [member.id]);

  const mayHistory = canSeeConsumptionHistory(role);
  const mayLTV = canSeeLTV(role);

  const onTopup = React.useCallback(
    ({
      amountCents,
      giftCents,
      note,
      paymentMethod
    }: {
      amountCents: number;
      giftCents: number;
      note: string;
      paymentMethod: string;
    }) => {
      setBalanceCents((b) => b + amountCents + giftCents);
      const now = new Date().toISOString();
      setCardTxns((prev) => [
        {
          id: `tx_new_${Date.now()}`,
          kind: 'topup',
          amountCents,
          giftCents,
          paymentMethod,
          store: storeName(member.storeId),
          operator: member.staffName,
          note,
          at: now
        },
        ...prev
      ]);
    },
    [member.storeId, member.staffName]
  );

  const onPointsAdjust = React.useCallback(
    (delta: number, reason: string) => {
      const next = Math.max(0, points + delta);
      setPoints(next);
      setPointsLedger((prev) => [
        ...prev,
        {
          id: `p_new_${Date.now()}`,
          kind: 'adjust',
          delta,
          balanceAfter: next,
          note: reason,
          at: new Date().toISOString()
        }
      ]);
    },
    [points]
  );

  const onTagsSave = React.useCallback((next: string[]) => {
    setTags(next);
  }, []);

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Breadcrumb + action bar */}
      <div className="flex flex-col gap-4">
        <Link
          href="/members"
          className="inline-flex items-center gap-2 text-sm text-foreground-soft hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {t('back')}
        </Link>
        <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="size-14">
              <AvatarFallback className={cn('text-base', avatarTone(member.id))}>
                {initials(member.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-3xl italic text-foreground">
                  {member.name}
                </h1>
                <RfmBadge bucket={member.rfmBucket} />
              </div>
              <p className="font-mono text-sm tabular-nums text-foreground-soft">
                {maskMobile(member.mobile, role)} · {member.id}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TopupDialog memberId={member.id} onCommit={onTopup} />
            <PointsDialog memberId={member.id} onCommit={onPointsAdjust} />
            <TagSheet
              initial={tags}
              locale={locale}
              onCommit={onTagsSave}
            />
          </div>
        </header>
      </div>

      {/* Main grid */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left — profile */}
        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="space-y-3">
                <ProfileRow
                  icon={Phone}
                  label={t('columns.mobile')}
                  value={maskMobile(member.mobile, role)}
                  mono
                />
                <ProfileRow
                  icon={Cake}
                  label={t('birthday')}
                  value={
                    member.birthday ? (
                      <span>
                        {formatDate(member.birthday, locale)}
                        {member.daysTo <= 14 && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            {t('birthdaySoon', { days: member.daysTo })}
                          </Badge>
                        )}
                      </span>
                    ) : (
                      '—'
                    )
                  }
                />
                <ProfileRow
                  icon={UserIcon}
                  label={t('gender')}
                  value={
                    member.gender === 'F'
                      ? t('genderF')
                      : member.gender === 'M'
                        ? t('genderM')
                        : t('genderOther')
                  }
                />
                <ProfileRow
                  icon={StoreIcon}
                  label={t('primaryStore')}
                  value={storeName(member.storeId)}
                />
                <ProfileRow
                  icon={UserIcon}
                  label={t('staff')}
                  value={member.staffName ?? t('noStaff')}
                />
                <ProfileRow
                  icon={CalendarDays}
                  label={t('joined', { date: '' }).trim()}
                  value={formatDate(member.joinedAt, locale)}
                />
              </div>
              <Separator />
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {t('tags')}
                  </span>
                  <TagSheet
                    initial={tags}
                    locale={locale}
                    onCommit={onTagsSave}
                    trigger={
                      <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                        <Plus className="size-3.5" /> {t('addTag')}
                      </Button>
                    }
                  />
                </div>
                {tags.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('noTags')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <Badge key={tag} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              {member.note && (
                <>
                  <Separator />
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {t('note')}
                    </p>
                    <p className="text-sm text-foreground-soft">{member.note}</p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-6">
              <div className="flex items-center justify-between">
                <CardDescription className="text-[11px] uppercase tracking-wide">
                  {t('card.currentBalance')}
                </CardDescription>
                <Wallet className="size-4 text-primary" aria-hidden />
              </div>
              <CardTitle className="font-mono text-3xl font-semibold tabular-nums">
                {formatMoneyCents(balanceCents)}
              </CardTitle>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {t('points.balance')}
                </span>
                <span className="font-mono text-sm tabular-nums">{points.toLocaleString(locale === 'zh-CN' ? 'zh-SG' : 'en-SG')}</span>
              </div>
              {!mayLTV && (
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Lock className="size-3" />
                  {t('ltvLocked')}
                </p>
              )}
            </CardContent>
          </Card>
        </aside>

        {/* Right — tabs */}
        <section className="min-w-0">
          <Tabs defaultValue="card">
            <TabsList className="flex w-full flex-wrap justify-start overflow-x-auto lg:w-auto">
              <TabsTrigger value="card">{t('tabs.cardMoney')}</TabsTrigger>
              <TabsTrigger value="count">{t('tabs.countCard')}</TabsTrigger>
              <TabsTrigger value="consume">{t('tabs.consume')}</TabsTrigger>
              <TabsTrigger value="points">{t('tabs.points')}</TabsTrigger>
              <TabsTrigger value="tags">{t('tabs.tags')}</TabsTrigger>
            </TabsList>

            <TabsContent value="card">
              <CardMoneyTab
                balanceCents={balanceCents}
                txns={cardTxns}
                locale={locale}
                memberId={member.id}
                onTopup={onTopup}
              />
            </TabsContent>

            <TabsContent value="count">
              <CountCardTab cards={countCards} locale={locale} />
            </TabsContent>

            <TabsContent value="consume">
              <ConsumeTab
                orders={orders}
                locale={locale}
                mayHistory={mayHistory}
              />
            </TabsContent>

            <TabsContent value="points">
              <PointsTab
                points={points}
                ledger={pointsLedger}
                locale={locale}
                memberId={member.id}
                onAdjust={onPointsAdjust}
              />
            </TabsContent>

            <TabsContent value="tags">
              <TagsTab
                tags={tags}
                locale={locale}
                onSave={onTagsSave}
              />
            </TabsContent>
          </Tabs>
        </section>
      </div>
    </div>
  );
}

// ─── Sub-views ──────────────────────────────────────────────────────────────

function ProfileRow({
  icon: Icon,
  label,
  value,
  mono
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <div className={cn('text-sm', mono && 'font-mono tabular-nums')}>{value}</div>
      </div>
    </div>
  );
}

function CardMoneyTab({
  balanceCents,
  txns,
  locale,
  memberId,
  onTopup
}: {
  balanceCents: number;
  txns: CardTxn[];
  locale: string;
  memberId: string;
  onTopup: Parameters<typeof TopupDialog>[0]['onCommit'];
}) {
  const t = useTranslations('members');
  const tCard = useTranslations('members.card');
  const kindLabel: Record<CardTxn['kind'], string> = {
    topup: tCard('topup'),
    consume: tCard('consume'),
    refund: tCard('refund'),
    adjust: tCard('adjust')
  };
  const kindTone: Record<CardTxn['kind'], 'success' | 'danger' | 'default' | 'outline'> = {
    topup: 'success',
    consume: 'default',
    refund: 'danger',
    adjust: 'outline'
  };
  return (
    <div className="space-y-4" id="card">
      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-3 p-6 sm:flex-row sm:items-end">
          <div>
            <CardDescription className="text-[11px] uppercase tracking-wide">
              {tCard('currentBalance')}
            </CardDescription>
            <CardTitle className="mt-1 font-mono text-4xl font-semibold tabular-nums">
              {formatMoneyCents(balanceCents)}
            </CardTitle>
          </div>
          <TopupDialog memberId={memberId} onCommit={onTopup} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg">{tCard('ledger')}</h3>
            <Badge variant="outline" className="tabular-nums">
              {txns.length}
            </Badge>
          </div>
          <ol className="space-y-3">
            {txns.map((tx) => {
              const negative = tx.amountCents < 0;
              return (
                <li
                  key={tx.id}
                  className="flex flex-col gap-2 rounded-md border border-border/70 bg-surface/40 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={kindTone[tx.kind]} className="text-[11px]">
                        {kindLabel[tx.kind]}
                      </Badge>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatDateTime(tx.at, locale)}
                      </span>
                      {tx.paymentMethod && (
                        <Badge variant="outline" className="text-[10px]">
                          {tx.paymentMethod}
                        </Badge>
                      )}
                    </div>
                    {tx.note && (
                      <p className="text-sm text-foreground-soft">{tx.note}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {tx.store} · {tCard('operator')} {tx.operator}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={cn(
                        'font-mono text-base font-semibold tabular-nums',
                        negative ? 'text-foreground' : 'text-success'
                      )}
                    >
                      {formatMoneyCents(tx.amountCents, { sign: true })}
                    </p>
                    {tx.giftCents ? (
                      <p className="text-[11px] text-muted-foreground">
                        + {t('card.gift')} {formatMoneyCents(tx.giftCents)}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}

function CountCardTab({
  cards,
  locale
}: {
  cards: CountCard[];
  locale: string;
}) {
  const t = useTranslations('members');
  const tCount = useTranslations('members.count');
  if (cards.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {tCount('empty')}
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {cards.map((c) => {
        const pct =
          c.totalSessions > 0
            ? Math.min(100, Math.max(0, Math.round((c.remaining / c.totalSessions) * 100)))
            : 0;
        return (
          <Card key={c.id}>
            <CardContent className="space-y-3 p-6">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base">{c.type}</CardTitle>
                <Badge variant={pct > 40 ? 'success' : 'default'} className="text-[11px]">
                  {tCount('remaining', { n: c.remaining, total: c.totalSessions })}
                </Badge>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-accent">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${pct}%` }}
                  aria-label={`${pct}%`}
                />
              </div>
              <div className="flex flex-col gap-1 text-xs text-foreground-soft">
                <span className="tabular-nums">
                  {tCount('validTo', { date: formatDate(c.expiresAt, locale) })}
                </span>
                <span className="tabular-nums">
                  {tCount('boughtAt', { date: formatDate(c.boughtAt, locale) })}
                </span>
                <span className="tabular-nums">
                  {tCount('price', { price: formatMoneyCents(c.priceCents) })}
                </span>
              </div>
              <Badge variant="outline" className="text-[10px]">
                {t('columns.consume')} · {c.totalSessions - c.remaining}
              </Badge>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function ConsumeTab({
  orders,
  locale,
  mayHistory
}: {
  orders: ConsumeOrder[];
  locale: string;
  mayHistory: boolean;
}) {
  const t = useTranslations('members');
  const tOrd = useTranslations('members.orders');

  if (!mayHistory) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
          <Lock className="size-5 text-muted-foreground" aria-hidden />
          <p className="font-medium">{t('permDenied')}</p>
          <p className="text-xs text-muted-foreground">{t('permDeniedHint')}</p>
        </CardContent>
      </Card>
    );
  }
  if (orders.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {tOrd('empty')}
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {orders.map((o) => (
        <Card key={o.id}>
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                  {o.orderSn}
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(o.at, locale)}
                </span>
              </div>
              <p className="text-sm">
                {o.items.join(' · ')}
              </p>
              <p className="text-xs text-muted-foreground">
                {o.store} · {tOrd('staff')} {o.staffName}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="text-[11px]">
                {o.paymentMethod}
              </Badge>
              <span className="font-mono text-base font-semibold tabular-nums">
                {formatMoneyCents(o.amountCents)}
              </span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function PointsTab({
  points,
  ledger,
  locale,
  memberId,
  onAdjust
}: {
  points: number;
  ledger: PointsLedgerRow[];
  locale: string;
  memberId: string;
  onAdjust: Parameters<typeof PointsDialog>[0]['onCommit'];
}) {
  const tPoints = useTranslations('members.points');
  const kindLabel: Record<PointsLedgerRow['kind'], string> = {
    earn: tPoints('earn'),
    redeem: tPoints('redeem'),
    adjust: tPoints('adjust')
  };
  const kindTone: Record<PointsLedgerRow['kind'], 'success' | 'default' | 'outline'> = {
    earn: 'success',
    redeem: 'default',
    adjust: 'outline'
  };
  return (
    <div className="space-y-4" id="points">
      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-3 p-6 sm:flex-row sm:items-end">
          <div>
            <CardDescription className="text-[11px] uppercase tracking-wide">
              {tPoints('balance')}
            </CardDescription>
            <CardTitle className="mt-1 font-mono text-4xl font-semibold tabular-nums">
              {points.toLocaleString(locale === 'zh-CN' ? 'zh-SG' : 'en-SG')}
            </CardTitle>
          </div>
          <PointsDialog memberId={memberId} onCommit={onAdjust} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-6">
          <h3 className="font-serif text-lg">{tPoints('ledger')}</h3>
          <ol className="space-y-3">
            {ledger
              .slice()
              .reverse()
              .map((row) => {
                const sign = row.delta > 0 ? '+' : '';
                return (
                  <li
                    key={row.id}
                    className="flex items-center justify-between rounded-md border border-border/70 bg-surface/40 p-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={kindTone[row.kind]} className="text-[11px]">
                          {kindLabel[row.kind]}
                        </Badge>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(row.at, locale)}
                        </span>
                      </div>
                      <p className="text-sm text-foreground-soft">{row.note}</p>
                    </div>
                    <div className="text-right">
                      <p
                        className={cn(
                          'font-mono text-sm font-semibold tabular-nums',
                          row.delta > 0 ? 'text-success' : 'text-foreground'
                        )}
                      >
                        {sign}
                        {row.delta.toLocaleString(locale === 'zh-CN' ? 'zh-SG' : 'en-SG')}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {tPoints('after')} {row.balanceAfter.toLocaleString()}
                      </p>
                    </div>
                  </li>
                );
              })}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}

function TagsTab({
  tags,
  locale,
  onSave
}: {
  tags: string[];
  locale: string;
  onSave: (next: string[]) => void;
}) {
  const t = useTranslations('members');
  return (
    <Card>
      <CardContent className="space-y-4 p-6" id="tags">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base">{t('tags')}</CardTitle>
            <CardDescription>
              {t('tagSheet.selected', { n: tags.length })}
            </CardDescription>
          </div>
          <TagSheet initial={tags} locale={locale} onCommit={onSave} />
        </div>
        {tags.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('noTags')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <Badge key={tag} className="bg-primary/10 text-primary" variant="outline">
                <TagsIcon className="mr-1 size-3" />
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
