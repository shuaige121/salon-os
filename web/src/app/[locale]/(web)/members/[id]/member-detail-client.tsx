'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Wallet,
  Phone,
  Cake,
  Store as StoreIcon,
  User as UserIcon,
  CalendarDays,
  Plus,
  Lock,
  AlertTriangle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle
} from '@/components/ui/card';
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
import { storeName } from '@/lib/fixtures/stores';
import {
  formatMoneyCents,
  formatDate,
  formatDateTime,
  maskMobile,
  canSeeConsumptionHistory,
  avatarTone,
  initials
} from '@/lib/format';
import { TopupDialog } from '@/components/members/topup-dialog';
import { PointsDialog } from '@/components/members/points-dialog';
import { TagSheet } from '@/components/members/tag-sheet';
import { useRole } from '@/components/members/use-role';
import {
  useCustomerDetail,
  type CustomerCardRow,
  type CustomerCardTxnRow,
  type CustomerOrderRow
} from '@/hooks/use-customer-detail';
import { ApiError } from '@/lib/api/client';

/**
 * Member detail — P0-6 live.
 *
 * Fetches `GET /api/customers/:id` via `useCustomerDetail` and renders the
 * real `customers` row + joined cards / card_transactions / orders. Fields the
 * backend does not compute (RFM bucket, loyalty points, tags) render an empty
 * state / "—" instead of fixture values. Top-up writes through to the live
 * `POST /api/cards/:id/adjust` endpoint; points / tags degrade to a
 * "backend not wired" notice (no points/tags surface exists yet).
 */
export function MemberDetailClient({
  memberId,
  locale
}: {
  memberId: string;
  locale: string;
}) {
  const t = useTranslations('members');
  const role = useRole();
  const query = useCustomerDetail(memberId);

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
        <p className="py-16 text-center text-sm text-muted-foreground">
          {t('loading')}
        </p>
      </div>
    );
  }

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
        <Link
          href="/members"
          className="inline-flex items-center gap-2 text-sm text-foreground-soft hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {t('back')}
        </Link>
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <AlertTriangle className="size-6 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              {notFound ? t('notFoundTitle') : t('loadErrorTitle')}
            </p>
            <p className="text-sm text-muted-foreground">
              {notFound
                ? t('notFoundBody')
                : t('loadErrorBody', {
                    msg: query.error?.message ?? 'unknown'
                  })}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { customer, cards, card_transactions: cardTxns, orders } = query.data;

  // Aggregate stored value across the member's cards (real + bonus balance).
  const balanceCents = cards.reduce(
    (sum, c) => sum + c.balance_cents + c.bonus_balance_cents,
    0
  );
  // Primary card for adjust actions: prefer an active card, else the first.
  const primaryCard: CustomerCardRow | null =
    cards.find((c) => c.status === 'active') ?? cards[0] ?? null;

  const name = customer.display_name || customer.id;
  const mobile = customer.phone_e164 ?? '';
  const gender = customer.gender;
  const mayHistory = canSeeConsumptionHistory(role);

  const refetch = () => {
    void query.refetch();
  };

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
              <AvatarFallback className={cn('text-base', avatarTone(customer.id))}>
                {initials(name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-3xl italic text-foreground">
                  {name}
                </h1>
                {/* RFM is not computed by the backend → no badge. */}
              </div>
              <p className="font-mono text-sm tabular-nums text-foreground-soft">
                {mobile ? maskMobile(mobile, role) : t('dash')} · {customer.id}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TopupDialog cardId={primaryCard?.id ?? null} onDone={refetch} />
            <PointsDialog />
            <TagSheet initial={[]} locale={locale} onCommit={() => {}} />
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
                  value={mobile ? maskMobile(mobile, role) : t('dash')}
                  mono
                />
                <ProfileRow
                  icon={Cake}
                  label={t('birthday')}
                  value={
                    customer.birthday
                      ? formatDate(customer.birthday, locale)
                      : t('dash')
                  }
                />
                <ProfileRow
                  icon={UserIcon}
                  label={t('gender')}
                  value={
                    gender === 'F' || gender === 'female'
                      ? t('genderF')
                      : gender === 'M' || gender === 'male'
                        ? t('genderM')
                        : gender
                          ? t('genderOther')
                          : t('dash')
                  }
                />
                <ProfileRow
                  icon={StoreIcon}
                  label={t('primaryStore')}
                  value={
                    customer.home_store_id
                      ? storeName(customer.home_store_id)
                      : t('dash')
                  }
                />
                <ProfileRow
                  icon={CalendarDays}
                  label={t('joined', { date: '' }).trim()}
                  value={formatDate(customer.created_at, locale)}
                />
              </div>
              <Separator />
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {t('tags')}
                  </span>
                  <TagSheet
                    initial={[]}
                    locale={locale}
                    onCommit={() => {}}
                    trigger={
                      <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                        <Plus className="size-3.5" /> {t('addTag')}
                      </Button>
                    }
                  />
                </div>
                {/* No tags column in the backend → empty state, not mock tags. */}
                <p className="text-xs text-muted-foreground">{t('noTags')}</p>
              </div>
              {customer.notes && (
                <>
                  <Separator />
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {t('note')}
                    </p>
                    <p className="text-sm text-foreground-soft">{customer.notes}</p>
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
              {cards.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('noCardTitle')}</p>
              ) : (
                <CardTitle className="font-mono text-3xl font-semibold tabular-nums">
                  {formatMoneyCents(balanceCents)}
                </CardTitle>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {t('points.balance')}
                </span>
                {/* No points backend → dash. */}
                <span className="font-mono text-sm tabular-nums">{t('dash')}</span>
              </div>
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
                hasCard={cards.length > 0}
                txns={cardTxns}
                locale={locale}
                cardId={primaryCard?.id ?? null}
                onDone={refetch}
              />
            </TabsContent>

            <TabsContent value="count">
              {/* No count-card (package) backend surface yet. */}
              <EmptyTab message={t('noCountCardBackend')} />
            </TabsContent>

            <TabsContent value="consume">
              <ConsumeTab orders={orders} locale={locale} mayHistory={mayHistory} />
            </TabsContent>

            <TabsContent value="points">
              {/* No points backend surface yet. */}
              <EmptyTab message={t('noPointsLedgerBackend')} />
            </TabsContent>

            <TabsContent value="tags">
              <EmptyTab message={t('noTagsBackend')} />
            </TabsContent>
          </Tabs>
        </section>
      </div>
    </div>
  );
}

// ─── Sub-views ──────────────────────────────────────────────────────────────

function EmptyTab({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="py-10 text-center text-sm text-muted-foreground">
        {message}
      </CardContent>
    </Card>
  );
}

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

/** Map a raw `card_transactions.txn_type` onto the UI tone/label buckets. */
const TXN_KIND: Record<
  CustomerCardTxnRow['txn_type'],
  'topup' | 'consume' | 'refund' | 'adjust'
> = {
  issue: 'adjust',
  topup: 'topup',
  bonus: 'topup',
  spend: 'consume',
  refund: 'refund',
  adjustment: 'adjust',
  expire: 'consume',
  transfer: 'adjust'
};

function CardMoneyTab({
  balanceCents,
  hasCard,
  txns,
  locale,
  cardId,
  onDone
}: {
  balanceCents: number;
  hasCard: boolean;
  txns: CustomerCardTxnRow[];
  locale: string;
  cardId: string | null;
  onDone: () => void;
}) {
  const t = useTranslations('members');
  const tCard = useTranslations('members.card');
  const kindLabel: Record<'topup' | 'consume' | 'refund' | 'adjust', string> = {
    topup: tCard('topup'),
    consume: tCard('consume'),
    refund: tCard('refund'),
    adjust: tCard('adjust')
  };
  const kindTone: Record<
    'topup' | 'consume' | 'refund' | 'adjust',
    'success' | 'danger' | 'default' | 'outline'
  > = {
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
            {hasCard ? (
              <CardTitle className="mt-1 font-mono text-4xl font-semibold tabular-nums">
                {formatMoneyCents(balanceCents)}
              </CardTitle>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">{t('noCardTitle')}</p>
            )}
          </div>
          <TopupDialog cardId={cardId} onDone={onDone} />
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
          {txns.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {tCard('ledger')} · {t('empty')}
            </p>
          ) : (
            <ol className="space-y-3">
              {txns.map((tx) => {
                const kind = TXN_KIND[tx.txn_type];
                const amount = tx.amount_cents;
                const negative = amount < 0;
                return (
                  <li
                    key={tx.id}
                    className="flex flex-col gap-2 rounded-md border border-border/70 bg-surface/40 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={kindTone[kind]} className="text-[11px]">
                          {kindLabel[kind]}
                        </Badge>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(tx.created_at, locale)}
                        </span>
                      </div>
                      {tx.reason && (
                        <p className="text-sm text-foreground-soft">{tx.reason}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p
                        className={cn(
                          'font-mono text-base font-semibold tabular-nums',
                          negative ? 'text-foreground' : 'text-success'
                        )}
                      >
                        {formatMoneyCents(amount, { sign: true })}
                      </p>
                      {tx.bonus_amount_cents ? (
                        <p className="text-[11px] text-muted-foreground">
                          + {t('card.gift')}{' '}
                          {formatMoneyCents(tx.bonus_amount_cents)}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ConsumeTab({
  orders,
  locale,
  mayHistory
}: {
  orders: CustomerOrderRow[];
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
                  {o.order_no}
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(o.closed_at ?? o.opened_at, locale)}
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {o.status}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {storeName(o.store_id)} · {o.business_date}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-base font-semibold tabular-nums">
                {formatMoneyCents(o.total_cents)}
              </span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
