'use client';

import { useTranslations } from 'next-intl';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { formatCents } from '@/lib/money';
import {
  type ClientEmployee,
  estTotalCost3yCents,
  monthlyTotalCostCents,
  profit3yCents
} from '@/lib/fixtures/staff';

/**
 * Salary tab · per MRRJ-REFERENCE.md §2.2:
 *   - Monthly total cost (per BUSINESS-RULES): base + $2000 rent + nat_overhead
 *   - 3-year est. cost = monthly × 36
 *   - profit3y = serviceRevenue − estTotalCost3y  (never + createAmount)
 */
export function SalaryPanel({
  employee,
  locale
}: {
  employee: ClientEmployee;
  locale: string;
}) {
  const t = useTranslations('staff.detail.salary');
  const moneyLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';

  const monthly = monthlyTotalCostCents(employee);
  const est3y = estTotalCost3yCents(employee);
  const profit = profit3yCents(employee);

  // CPF employer 17% ONLY for SGP; always compute so the row is visible.
  const cpfEmployer =
    employee.monthlyBaseCents !== null && employee.nationality === 'SGP'
      ? Math.round(employee.monthlyBaseCents * 0.17)
      : null;
  const rentCents = 200_000; // flat $2000

  if (employee.monthlyBaseCents === null) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface/40 p-8 text-center text-sm text-muted-foreground">
        {t('noData')}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label={t('base')} value={formatCents(employee.monthlyBaseCents, moneyLocale)} />
        <Stat label={t('levy')} value={formatCents(employee.levyCentsMonthly, moneyLocale)} />
        <Stat
          label={t('cpfEmployer')}
          value={formatCents(cpfEmployer, moneyLocale)}
        />
        <Stat
          label={t('monthlyTotalCost')}
          value={formatCents(monthly, moneyLocale)}
          emphasis
        />
        <Stat
          label={t('est3y')}
          value={formatCents(est3y, moneyLocale)}
          sub="× 36"
        />
        <Stat
          label={t('profit3y')}
          value={formatCents(profit, moneyLocale)}
          emphasis
          tone={profit !== null && profit >= 0 ? 'pos' : 'neg'}
        />
      </div>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('monthlyTable')}
        </h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('month')}</TableHead>
              <TableHead className="text-right">{t('base2')}</TableHead>
              <TableHead className="text-right">{t('levy2')}</TableHead>
              <TableHead className="text-right">{t('cpf')}</TableHead>
              <TableHead className="text-right">{t('total')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {['2026-02', '2026-03', '2026-04'].map((m) => (
              <TableRow key={m}>
                <TableCell className="font-mono text-sm">{m}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatCents(employee.monthlyBaseCents, moneyLocale)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatCents(employee.levyCentsMonthly, moneyLocale)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatCents(cpfEmployer, moneyLocale)}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold tabular-nums">
                  {formatCents(monthly, moneyLocale)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          + {formatCents(rentCents, moneyLocale)} 店租 flat · profit3y {formatCents(profit, moneyLocale)}
        </p>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  emphasis,
  tone
}: {
  label: string;
  value: string;
  sub?: string;
  emphasis?: boolean;
  tone?: 'pos' | 'neg';
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-elev p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={`mt-2 font-mono tabular-nums ${emphasis ? 'text-2xl font-semibold' : 'text-lg'} ${
          tone === 'pos'
            ? 'text-[var(--color-success)]'
            : tone === 'neg'
              ? 'text-[var(--color-danger)]'
              : 'text-foreground'
        }`}
      >
        {value}
      </p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
