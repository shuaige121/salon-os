'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import { Link } from '@/i18n/navigation';
import { NationalityBadge } from './nationality-badge';
import { BindDeviceDialog } from './bind-device-dialog';
import useSWR from 'swr';
import { isLiveMode, swrApi } from '@/lib/api';
import { NewEmployeeDialog } from './new-employee-dialog';
import type { EmployeeStatus, Nationality } from '@/lib/fixtures/staff';

// Local narrowed type — the page only sends fields we render in the list.
export interface ListEmployee {
  id: string;
  employeeCode: string;
  name: string;
  mobile: string;
  primaryStoreId: string;
  nationality: Nationality;
  status: EmployeeStatus;
  monthlyBaseCents: number | null;
}

interface StoreLite {
  id: string;
  name: string;
  code: string;
}

type NatFilter = 'all' | Nationality;
type StatusFilter = 'all' | EmployeeStatus;
type SalaryFilter = 'all' | 'yes' | 'no';

const NAT_CHIPS: NatFilter[] = ['all', 'SGP', 'MYS', 'CHN', 'other'];

/** Backend employee shape → list row (live demo mode). */
type ApiEmp = {
  id: string;
  name: string;
  mobile: string;
  nationality: string;
  primary_store_id: string | null;
  status: string;
  monthly_base_cents: number | string | null;
};
function apiToListEmployee(e: ApiEmp): ListEmployee {
  return {
    id: e.id,
    employeeCode: e.id,
    name: e.name,
    mobile: e.mobile,
    primaryStoreId: e.primary_store_id ?? '',
    nationality: e.nationality as Nationality,
    status: e.status as EmployeeStatus,
    monthlyBaseCents: e.monthly_base_cents == null ? null : Number(e.monthly_base_cents)
  };
}

export function StaffListClient({
  employees,
  stores,
  locale
}: {
  employees: ListEmployee[];
  stores: StoreLite[];
  locale: string;
}) {
  const t = useTranslations('staff');
  const [storeId, setStoreId] = useState<'all' | string>('all');
  const [nat, setNat] = useState<NatFilter>('all');
  const [salary, setSalary] = useState<SalaryFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [query, setQuery] = useState('');
  const [bindTarget, setBindTarget] = useState<{ id: string; name: string } | null>(null);

  // Live demo: pull the roster from the self-hosted backend; "新增员工" then
  // creates real, loginable accounts that show up here. Falls back to the RSC
  // fixtures (static sample) when not in a demo session.
  const live = isLiveMode();
  const { data: liveResp, mutate: mutateStaff } = useSWR<{ data: ApiEmp[] }>(
    live ? '/employees' : null,
    swrApi
  );
  const sourceEmployees = liveResp?.data ? liveResp.data.map(apiToListEmployee) : employees;

  const storeNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of stores) m.set(s.id, s.name);
    return m;
  }, [stores]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceEmployees.filter((e) => {
      if (storeId !== 'all' && e.primaryStoreId !== storeId) return false;
      if (nat !== 'all' && e.nationality !== nat) return false;
      if (status !== 'all' && e.status !== status) return false;
      if (salary === 'yes' && e.monthlyBaseCents === null) return false;
      if (salary === 'no' && e.monthlyBaseCents !== null) return false;
      if (q) {
        const hay = `${e.name} ${e.mobile} ${e.employeeCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sourceEmployees, storeId, nat, status, salary, query]);

  const moneyLocale = locale === 'zh-CN' ? 'zh-SG' : 'en-SG';

  return (
    <div className="flex flex-col gap-6">
      {/* Filter bar */}
      <div className="flex flex-wrap items-end gap-4 rounded-lg border border-border bg-surface/60 p-4">
        <div className="flex flex-col gap-2">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('filters.store')}
          </Label>
          <select
            className="h-9 rounded-sm border border-border bg-surface-elev px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
          >
            <option value="all">{t('filters.allStores')}</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('filters.nationality')}
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {NAT_CHIPS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNat(n)}
                className={cn(
                  'h-8 rounded-full border border-border px-3 text-xs font-medium transition-colors',
                  nat === n
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-surface-elev hover:bg-accent'
                )}
              >
                {n === 'all' ? t('filters.all') : n === 'other' ? 'Other' : n}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('filters.hasSalary')}
          </Label>
          <div className="flex items-center gap-1 rounded-full border border-border bg-surface-elev p-0.5">
            {(['all', 'yes', 'no'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setSalary(v)}
                className={cn(
                  'h-7 rounded-full px-3 text-xs font-medium transition-colors',
                  salary === v ? 'bg-primary text-primary-foreground' : 'text-foreground-soft'
                )}
              >
                {v === 'all' ? t('filters.all') : v === 'yes' ? '✓' : '✗'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('filters.status')}
          </Label>
          <div className="flex items-center gap-1 rounded-full border border-border bg-surface-elev p-0.5">
            {(
              [
                { value: 'all', label: t('filters.all') },
                { value: 'active', label: t('filters.active') },
                { value: 'resigned', label: t('filters.resigned') }
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value)}
                className={cn(
                  'h-7 rounded-full px-3 text-xs font-medium transition-colors',
                  status === opt.value
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground-soft'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ml-auto flex min-w-[220px] flex-1 flex-col gap-2">
          <Label htmlFor="staff-search" className="text-xs uppercase tracking-wide text-muted-foreground">
            {t('filters.search')}
          </Label>
          <Input
            id="staff-search"
            placeholder={t('filters.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="flex items-end">
          <NewEmployeeDialog onCreated={() => mutateStaff()} />
        </div>
      </div>

      {/* Table */}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('table.name')}</TableHead>
            <TableHead>{t('table.store')}</TableHead>
            <TableHead>{t('table.nationality')}</TableHead>
            <TableHead className="text-right">{t('table.base')}</TableHead>
            <TableHead className="text-center">{t('table.hasSalary')}</TableHead>
            <TableHead>{t('table.status')}</TableHead>
            <TableHead className="text-right">{t('table.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={7}
                className="py-10 text-center text-muted-foreground"
              >
                {t('table.empty')}
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-medium">{e.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {e.employeeCode} · {e.mobile}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">
                  {storeNameById.get(e.primaryStoreId) ?? '—'}
                </TableCell>
                <TableCell>
                  <NationalityBadge nationality={e.nationality} />
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {e.monthlyBaseCents === null ? (
                    <span className="text-muted-foreground">{t('table.noSalary')}</span>
                  ) : (
                    formatCents(e.monthlyBaseCents, moneyLocale)
                  )}
                </TableCell>
                <TableCell className="text-center">
                  {e.monthlyBaseCents === null ? (
                    <X className="mx-auto size-4 text-muted-foreground" />
                  ) : (
                    <Check className="mx-auto size-4 text-[var(--color-success)]" />
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={e.status === 'active' ? 'success' : 'outline'}>
                    {e.status === 'active' ? t('filters.active') : t('filters.resigned')}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/staff/${e.id}`}>{t('table.view')}</Link>
                    </Button>
                    <Button variant="ghost" size="sm">
                      {t('table.edit')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setBindTarget({ id: e.id, name: e.name })}
                    >
                      {t('table.bindDevice')}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <BindDeviceDialog
        open={bindTarget !== null}
        onOpenChange={(v) => {
          if (!v) setBindTarget(null);
        }}
        employeeId={bindTarget?.id ?? ''}
        employeeName={bindTarget?.name ?? ''}
      />
    </div>
  );
}
