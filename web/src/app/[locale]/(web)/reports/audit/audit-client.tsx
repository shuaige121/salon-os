'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import useSWR from 'swr';
import { AlertTriangle, Banknote, ChevronDown, ChevronRight, Moon, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import {
  AUDIT_TOTALS,
  EARLY_REFUNDS,
  MEMBER_CONSUME_AMOUNT,
  MEMBER_CONSUME_COUNT,
  PAYMENT_VARIANTS
} from '@/lib/fixtures/audit';
import type {
  EarlyRefundFinding,
  MemberConsumeAmountFinding,
  MemberConsumeCountFinding,
  PaymentVariantFinding
} from '@/lib/fixtures/types';
import { formatCents, formatNumber } from '@/lib/fixtures/format';

interface AuditPayload {
  earlyRefunds: EarlyRefundFinding[];
  consumeAmount: MemberConsumeAmountFinding[];
  consumeCount: MemberConsumeCountFinding[];
  paymentVariants: PaymentVariantFinding[];
}

async function fetchAudit(): Promise<AuditPayload> {
  return {
    earlyRefunds: EARLY_REFUNDS,
    consumeAmount: MEMBER_CONSUME_AMOUNT,
    consumeCount: MEMBER_CONSUME_COUNT,
    paymentVariants: PAYMENT_VARIANTS
  };
}

type SectionKey =
  | 'earlyRefunds'
  | 'consumeAmount'
  | 'consumeCount'
  | 'paymentVariants';

const SECTION_ICONS: Record<SectionKey, typeof AlertTriangle> = {
  earlyRefunds: Moon,
  consumeAmount: Banknote,
  consumeCount: Users,
  paymentVariants: AlertTriangle
};

export function AuditClient({ locale: _locale }: { locale: string }) {
  const t = useTranslations('reports.audit');
  const tSec = useTranslations('reports.audit.sections');
  const tDesc = useTranslations('reports.audit.descriptions');
  const tCols = useTranslations('reports.audit.columns');

  const { data } = useSWR('audit', fetchAudit);
  const audit = data ?? {
    earlyRefunds: [],
    consumeAmount: [],
    consumeCount: [],
    paymentVariants: []
  };

  const [open, setOpen] = useState<Record<SectionKey, boolean>>({
    earlyRefunds: true,
    consumeAmount: false,
    consumeCount: false,
    paymentVariants: false
  });

  function toggle(k: SectionKey) {
    setOpen((o) => ({ ...o, [k]: !o[k] }));
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Summary cards */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(SECTION_ICONS) as SectionKey[]).map((key) => {
          const Icon = SECTION_ICONS[key];
          const total =
            key === 'earlyRefunds'
              ? AUDIT_TOTALS.earlyRefunds
              : key === 'consumeAmount'
              ? AUDIT_TOTALS.consumeAmount
              : key === 'consumeCount'
              ? AUDIT_TOTALS.consumeCount
              : AUDIT_TOTALS.paymentVariants;
          return (
            <Card key={key} className="transition-shadow hover:shadow-md">
              <CardContent className="flex items-start gap-3 p-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <Icon className="size-5" aria-hidden />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="text-xs uppercase tracking-wide text-foreground-soft">
                    {tSec(key)}
                  </div>
                  <div className="font-mono text-2xl font-semibold tabular-nums">
                    {formatNumber(total)}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Early refunds */}
      <SectionPanel
        open={open.earlyRefunds}
        onToggle={() => toggle('earlyRefunds')}
        title={tSec('earlyRefunds')}
        subtitle={tDesc('earlyRefunds', { total: AUDIT_TOTALS.earlyRefunds })}
        count={audit.earlyRefunds.length}
        total={AUDIT_TOTALS.earlyRefunds}
        showingLabel={t('showing', {
          shown: audit.earlyRefunds.length,
          total: AUDIT_TOTALS.earlyRefunds
        })}
      >
        <table className="w-full min-w-[700px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
              <th className="px-4 py-2 font-medium">{tCols('orderSn')}</th>
              <th className="px-4 py-2 font-medium">{tCols('time')}</th>
              <th className="px-4 py-2 font-medium">{tCols('store')}</th>
              <th className="px-4 py-2 font-medium">{tCols('employee')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('amount')}</th>
            </tr>
          </thead>
          <tbody>
            {audit.earlyRefunds.map((r) => (
              <tr key={r.id} className="border-b border-border/50">
                <td className="px-4 py-2">
                  <Link
                    href={`/bills/${r.orderSn}`}
                    className="font-mono text-[13px] text-primary hover:underline"
                  >
                    {r.orderSn}
                  </Link>
                </td>
                <td className="px-4 py-2 font-mono text-xs text-foreground-soft">
                  {r.refundTimeSgt}
                </td>
                <td className="px-4 py-2">{r.store}</td>
                <td className="px-4 py-2">
                  <Link
                    href={`/staff/${r.employeeId}`}
                    className="text-primary hover:underline"
                  >
                    {r.employeeName}
                  </Link>
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums text-danger">
                  {formatCents(r.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionPanel>

      {/* Consume amount mismatch */}
      <SectionPanel
        open={open.consumeAmount}
        onToggle={() => toggle('consumeAmount')}
        title={tSec('consumeAmount')}
        subtitle={tDesc('consumeAmount', { total: AUDIT_TOTALS.consumeAmount })}
        count={audit.consumeAmount.length}
        total={AUDIT_TOTALS.consumeAmount}
        showingLabel={t('showing', {
          shown: audit.consumeAmount.length,
          total: AUDIT_TOTALS.consumeAmount
        })}
      >
        <table className="w-full min-w-[800px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
              <th className="px-4 py-2 font-medium">{tCols('memberId')}</th>
              <th className="px-4 py-2 font-medium">{tCols('memberName')}</th>
              <th className="px-4 py-2 font-medium">{tCols('mobile')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('recorded')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('actual')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('diff')}</th>
            </tr>
          </thead>
          <tbody>
            {audit.consumeAmount.map((r) => (
              <tr key={r.id} className="border-b border-border/50">
                <td className="px-4 py-2 font-mono text-[13px]">{r.memberId}</td>
                <td className="px-4 py-2">{r.memberName}</td>
                <td className="px-4 py-2 font-mono text-xs text-foreground-soft">
                  {r.mobile}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {formatCents(r.recordedConsumeCents)}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {formatCents(r.actualSumCents)}
                </td>
                <td
                  className={cn(
                    'px-4 py-2 text-right font-mono tabular-nums font-semibold',
                    r.diffCents < 0 ? 'text-danger' : 'text-warn'
                  )}
                >
                  {formatCents(r.diffCents, { showSign: true })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionPanel>

      {/* Consume count mismatch */}
      <SectionPanel
        open={open.consumeCount}
        onToggle={() => toggle('consumeCount')}
        title={tSec('consumeCount')}
        subtitle={tDesc('consumeCount', { total: AUDIT_TOTALS.consumeCount })}
        count={audit.consumeCount.length}
        total={AUDIT_TOTALS.consumeCount}
        showingLabel={t('showing', {
          shown: audit.consumeCount.length,
          total: AUDIT_TOTALS.consumeCount
        })}
      >
        <table className="w-full min-w-[700px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
              <th className="px-4 py-2 font-medium">{tCols('memberId')}</th>
              <th className="px-4 py-2 font-medium">{tCols('memberName')}</th>
              <th className="px-4 py-2 font-medium">{tCols('mobile')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('recorded')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('actual')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('diff')}</th>
            </tr>
          </thead>
          <tbody>
            {audit.consumeCount.map((r) => (
              <tr key={r.id} className="border-b border-border/50">
                <td className="px-4 py-2 font-mono text-[13px]">{r.memberId}</td>
                <td className="px-4 py-2">{r.memberName}</td>
                <td className="px-4 py-2 font-mono text-xs text-foreground-soft">
                  {r.mobile}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {formatNumber(r.recordedCount)}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {formatNumber(r.actualCount)}
                </td>
                <td
                  className={cn(
                    'px-4 py-2 text-right font-mono tabular-nums font-semibold',
                    r.diff < 0 ? 'text-danger' : 'text-warn'
                  )}
                >
                  {r.diff > 0 ? `+${r.diff}` : r.diff}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionPanel>

      {/* Payment variants */}
      <SectionPanel
        open={open.paymentVariants}
        onToggle={() => toggle('paymentVariants')}
        title={tSec('paymentVariants')}
        subtitle={tDesc('paymentVariants', { total: AUDIT_TOTALS.paymentVariants })}
        count={audit.paymentVariants.length}
        total={AUDIT_TOTALS.paymentVariants}
        showingLabel={t('showing', {
          shown: audit.paymentVariants.length,
          total: AUDIT_TOTALS.paymentVariants
        })}
      >
        <table className="w-full min-w-[700px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-foreground-soft">
              <th className="px-4 py-2 font-medium">{tCols('raw')}</th>
              <th className="px-4 py-2 font-medium">{tCols('normalised')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('occurrences')}</th>
              <th className="px-4 py-2 text-right font-medium">{tCols('total')}</th>
            </tr>
          </thead>
          <tbody>
            {audit.paymentVariants.map((r) => (
              <tr key={r.id} className="border-b border-border/50">
                <td className="px-4 py-2 font-mono text-xs">
                  <code className="rounded bg-surface px-1.5 py-0.5">{JSON.stringify(r.rawName)}</code>
                </td>
                <td className="px-4 py-2">
                  <Badge variant="success">{r.normalisedTo}</Badge>
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {formatNumber(r.occurrences)}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums">
                  {formatCents(r.totalAmountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionPanel>
    </div>
  );
}

function SectionPanel({
  open,
  onToggle,
  title,
  subtitle,
  count,
  total,
  showingLabel,
  children
}: {
  open: boolean;
  onToggle: () => void;
  title: string;
  subtitle: string;
  count: number;
  total: number;
  showingLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="p-0">
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-3 p-5 text-left transition-colors hover:bg-accent/30"
          aria-expanded={open}
        >
          <div className="flex min-w-0 items-start gap-3">
            {open ? (
              <ChevronDown className="mt-1 size-4 shrink-0 text-foreground-soft" aria-hidden />
            ) : (
              <ChevronRight className="mt-1 size-4 shrink-0 text-foreground-soft" aria-hidden />
            )}
            <div className="min-w-0">
              <h3 className="font-serif text-lg text-foreground">{title}</h3>
              <p className="text-xs text-foreground-soft">{subtitle}</p>
            </div>
          </div>
          <Badge variant={count < total ? 'outline' : 'success'}>
            {formatNumber(count)} / {formatNumber(total)}
          </Badge>
        </button>
        {open && (
          <>
            <div className="overflow-x-auto border-t border-border">{children}</div>
            <div className="border-t border-border bg-surface/50 px-5 py-2 text-xs text-foreground-soft">
              {showingLabel}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
