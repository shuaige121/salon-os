'use client';

import type { ComponentType, ReactNode } from 'react';
import useSWR from 'swr';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  CalendarDays,
  CreditCard,
  Phone,
  ReceiptText,
  StickyNote,
  Store as StoreIcon,
  User as UserIcon,
  Wallet
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link } from '@/i18n/navigation';
import { ApiError, apiFetch } from '@/lib/api/client';
import {
  avatarTone,
  formatDate,
  formatDateTime,
  formatMoneyCents,
  initials,
  maskMobile
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { useRole } from '@/components/members/use-role';

interface Customer {
  id: string;
  display_name: string;
  phone_e164: string | null;
  email: string | null;
  gender: string | null;
  birthday: string | null;
  home_store_id: string | null;
  store_name: string | null;
  status: string;
  marketing_consent: 0 | 1;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface MemberMetrics {
  total_spent_cents: string;
  order_count: number;
  last_visit_date: string | null;
  card_balance_cents: number;
  bonus_balance_cents: number;
}

interface MemberCard {
  id: string;
  card_no: string;
  card_type_name: string | null;
  status: string;
  opened_at: string;
  expires_at: string | null;
  balance_cents: number;
  bonus_balance_cents: number;
  total_topup_cents: number;
  total_spend_cents: number;
}

interface CardTransaction {
  id: string;
  card_id: string;
  txn_type: string;
  amount_cents: number;
  bonus_amount_cents: number;
  balance_after_cents: number;
  reason: string | null;
  created_at: string;
}

interface OrderRow {
  id: string;
  order_no: string;
  business_date: string;
  status: string;
  total_cents: number;
  paid_cents: number;
  balance_due_cents: number;
  created_at: string;
}

interface CustomerNote {
  id: string;
  note_type: string;
  note: string;
  visibility: string;
  created_at: string;
}

interface MemberDetailResponse {
  ok: true;
  customer: Customer;
  metrics: MemberMetrics;
  cards: MemberCard[];
  card_transactions: CardTransaction[];
  orders: OrderRow[];
  notes: CustomerNote[];
}

export function MemberDetailClient({
  id,
  locale
}: {
  id: string;
  locale: string;
}) {
  const t = useTranslations('members');
  const role = useRole();
  const { data, error, isLoading } = useSWR<MemberDetailResponse>(
    `/api/members/${id}`,
    () => apiFetch<MemberDetailResponse>(`/api/members/${encodeURIComponent(id)}`)
  );

  const money = (cents: number | string | null | undefined) =>
    formatMoneyCents(Number(cents ?? 0), { locale: locale === 'zh-CN' ? 'zh-SG' : 'en-SG' });

  return (
    <div className="flex flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      <Link
        href="/members"
        className="inline-flex w-fit items-center gap-2 text-sm text-foreground-soft hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t('back')}
      </Link>

      {isLoading ? (
        <Card>
          <CardContent className="p-8">
            <div className="h-10 w-48 animate-pulse rounded bg-muted/60" />
            <div className="mt-4 h-5 w-72 animate-pulse rounded bg-muted/40" />
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-6 text-sm">
            <p className="font-medium text-destructive">
              {error instanceof ApiError && error.status === 404
                ? '未找到该会员'
                : error instanceof ApiError && error.status === 403
                  ? '无权限查看该会员'
                  : '加载会员失败'}
            </p>
            <p className="mt-1 text-muted-foreground">{(error as Error).message}</p>
          </CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar className="size-14">
                <AvatarFallback className={cn('text-base', avatarTone(data.customer.id))}>
                  {initials(data.customer.display_name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-3xl italic text-foreground">
                    {data.customer.display_name}
                  </h1>
                  <Badge variant={data.customer.status === 'active' ? 'success' : 'outline'}>
                    {data.customer.status}
                  </Badge>
                </div>
                <p className="font-mono text-sm tabular-nums text-foreground-soft">
                  {maskMobile(data.customer.phone_e164 ?? '', role)} · {data.customer.id}
                </p>
              </div>
            </div>
          </header>

          <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
            <aside className="space-y-4">
              <Card>
                <CardContent className="space-y-4 p-6">
                  <ProfileRow
                    icon={Phone}
                    label={t('columns.mobile')}
                    value={maskMobile(data.customer.phone_e164 ?? '', role)}
                    mono
                  />
                  <ProfileRow
                    icon={StoreIcon}
                    label={t('primaryStore')}
                    value={data.customer.store_name ?? data.customer.home_store_id ?? '—'}
                  />
                  <ProfileRow
                    icon={UserIcon}
                    label={t('gender')}
                    value={data.customer.gender ?? '—'}
                  />
                  <ProfileRow
                    icon={CalendarDays}
                    label={t('birthday')}
                    value={formatDate(data.customer.birthday, locale)}
                  />
                  <ProfileRow
                    icon={CalendarDays}
                    label={t('joined', { date: '' }).trim()}
                    value={formatDate(data.customer.created_at, locale)}
                  />
                  <Separator />
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {t('note')}
                    </p>
                    <p className="text-sm text-foreground-soft">
                      {data.customer.notes || '—'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3 p-6">
                  <MetricLine
                    icon={Wallet}
                    label={t('card.currentBalance')}
                    value={money(data.metrics.card_balance_cents + data.metrics.bonus_balance_cents)}
                  />
                  <MetricLine
                    icon={ReceiptText}
                    label={t('columns.totalSpent')}
                    value={money(data.metrics.total_spent_cents)}
                  />
                  <MetricLine
                    icon={CalendarDays}
                    label={t('columns.lastVisit')}
                    value={formatDate(data.metrics.last_visit_date, locale)}
                  />
                  <MetricLine
                    icon={CreditCard}
                    label="订单数"
                    value={String(data.metrics.order_count)}
                  />
                </CardContent>
              </Card>
            </aside>

            <section className="min-w-0">
              <Tabs defaultValue="cards">
                <TabsList className="flex w-full flex-wrap justify-start overflow-x-auto lg:w-auto">
                  <TabsTrigger value="cards">{t('tabs.cardMoney')}</TabsTrigger>
                  <TabsTrigger value="orders">{t('tabs.consume')}</TabsTrigger>
                  <TabsTrigger value="ledger">{t('tabs.points')}</TabsTrigger>
                  <TabsTrigger value="notes">{t('note')}</TabsTrigger>
                </TabsList>

                <TabsContent value="cards">
                  <DataTable
                    empty="暂无会员卡"
                    headers={['卡号', '类型', '状态', '余额', '开卡', '到期']}
                    rows={data.cards.map((card) => [
                      card.card_no,
                      card.card_type_name ?? '—',
                      card.status,
                      money(card.balance_cents + card.bonus_balance_cents),
                      formatDate(card.opened_at, locale),
                      formatDate(card.expires_at, locale)
                    ])}
                  />
                </TabsContent>

                <TabsContent value="orders">
                  <DataTable
                    empty="暂无消费记录"
                    headers={['单号', '日期', '状态', '总额', '已付', '待付']}
                    rows={data.orders.map((order) => [
                      order.order_no,
                      formatDate(order.business_date, locale),
                      order.status,
                      money(order.total_cents),
                      money(order.paid_cents),
                      money(order.balance_due_cents)
                    ])}
                  />
                </TabsContent>

                <TabsContent value="ledger">
                  <DataTable
                    empty="暂无卡金流水"
                    headers={['时间', '类型', '金额', '赠送', '余额', '备注']}
                    rows={data.card_transactions.map((txn) => [
                      formatDateTime(txn.created_at, locale),
                      txn.txn_type,
                      money(txn.amount_cents),
                      money(txn.bonus_amount_cents),
                      money(txn.balance_after_cents),
                      txn.reason ?? '—'
                    ])}
                  />
                </TabsContent>

                <TabsContent value="notes">
                  <DataTable
                    empty="暂无备注"
                    headers={['时间', '类型', '可见性', '内容']}
                    rows={data.notes.map((note) => [
                      formatDateTime(note.created_at, locale),
                      note.note_type,
                      note.visibility,
                      note.note
                    ])}
                  />
                </TabsContent>
              </Tabs>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

function ProfileRow({
  icon: Icon,
  label,
  value,
  mono
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className={cn('break-words text-foreground', mono && 'font-mono tabular-nums')}>
          {value}
        </p>
      </div>
    </div>
  );
}

function MetricLine({
  icon: Icon,
  label,
  value
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <span className="font-mono text-sm font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function DataTable({
  headers,
  rows,
  empty
}: {
  headers: string[];
  rows: string[][];
  empty: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <StickyNote className="size-4" />
          {headers[0]}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                {headers.map((header) => (
                  <TableHead key={header}>{header}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={headers.length} className="py-10 text-center text-muted-foreground">
                    {empty}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, index) => (
                  <TableRow key={index}>
                    {row.map((cell, cellIndex) => (
                      <TableCell
                        key={`${index}-${cellIndex}`}
                        className={cellIndex === 0 ? 'font-mono text-xs tabular-nums' : undefined}
                      >
                        {cell}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
