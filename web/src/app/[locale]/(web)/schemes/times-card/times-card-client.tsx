'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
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
import { ConfirmDeleteDialog } from '@/components/schemes/confirm-delete-dialog';
import {
  RowActions,
  SchemePageShell,
  useDeleteConfirm
} from '@/components/schemes/scheme-page-shell';
import { useSchemeStore } from '@/lib/schemes/store';
import { formatCents, parseDollarsToCents } from '@/lib/money';
import { MOCK_SERVICES } from '@/lib/mocks/cashier';
import type { TimesCardScheme } from '@/lib/mocks/schemes';

type Draft = {
  id?: string;
  name: string;
  totalTimes: string;
  priceDollars: string;
  serviceIds: string[];
  validityDays: string;
  active: boolean;
};

const BLANK: Draft = {
  name: '',
  totalTimes: '10',
  priceDollars: '',
  serviceIds: [],
  validityDays: '365',
  active: true
};

export function TimesCardPage({
  locale,
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('schemes.timesCard');
  const tCommon = useTranslations('schemes.common');
  const store = useSchemeStore<TimesCardScheme>('times-card');
  const del = useDeleteConfirm();
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const filtered = useMemo(
    () => store.items.filter((r) => r.name.toLowerCase().includes(filter.trim().toLowerCase())),
    [filter, store.items]
  );

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error(tCommon('nameRequired'));
      return;
    }
    const payload = {
      name: draft.name,
      totalTimes: Number(draft.totalTimes) || 0,
      priceCents: parseDollarsToCents(draft.priceDollars),
      serviceIds: draft.serviceIds,
      validityDays: Number(draft.validityDays) || 0,
      active: draft.active
    };
    if (draft.id) {
      store.update(draft.id, payload);
      toast.success(tCommon('updated'));
    } else {
      store.create(payload);
      toast.success(tCommon('created'));
    }
    setDraft(null);
  };

  const editFromRow = (row: TimesCardScheme) =>
    setDraft({
      id: row.id,
      name: row.name,
      totalTimes: String(row.totalTimes),
      priceDollars: (row.priceCents / 100).toFixed(2),
      serviceIds: row.serviceIds,
      validityDays: String(row.validityDays),
      active: row.active
    });

  const serviceName = (id: string) => {
    const s = MOCK_SERVICES.find((svc) => svc.id === id);
    if (!s) return id;
    return locale === 'en' ? s.nameEn : s.name;
  };

  const toggleService = (id: string) =>
    setDraft((d) => {
      if (!d) return d;
      return {
        ...d,
        serviceIds: d.serviceIds.includes(id)
          ? d.serviceIds.filter((x) => x !== id)
          : [...d.serviceIds, id]
      };
    });

  return (
    <>
      <SchemePageShell
        title={title}
        subtitle={subtitle}
        total={filtered.length}
        filter={filter}
        onFilterChange={setFilter}
        onCreate={() => setDraft({ ...BLANK })}
      >
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('col.name')}</TableHead>
                <TableHead className="text-right">{t('col.totalTimes')}</TableHead>
                <TableHead className="text-right">{t('col.price')}</TableHead>
                <TableHead>{t('col.services')}</TableHead>
                <TableHead className="text-right">{t('col.validity')}</TableHead>
                <TableHead>{t('col.status')}</TableHead>
                <TableHead className="w-0 text-right">{tCommon('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {row.totalTimes}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatCents(row.priceCents, locale)}
                  </TableCell>
                  <TableCell className="max-w-[14rem] truncate text-xs text-muted-foreground">
                    {row.serviceIds.map(serviceName).join(' · ') || '—'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.validityDays} d
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.active ? 'success' : 'default'}>
                      {row.active ? tCommon('active') : tCommon('inactive')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <RowActions onEdit={() => editFromRow(row)} onDelete={() => del.ask(row)} />
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                    {tCommon('empty')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <ul className="flex flex-col gap-3 md:hidden">
          {filtered.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-2 rounded-md border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-foreground">{row.name}</p>
                <Badge variant={row.active ? 'success' : 'default'}>
                  {row.active ? tCommon('active') : tCommon('inactive')}
                </Badge>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs text-foreground-soft">
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.totalTimes')}</dt>
                  <dd className="font-mono tabular-nums">{row.totalTimes}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.price')}</dt>
                  <dd className="font-mono tabular-nums">{formatCents(row.priceCents, locale)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.services')}</dt>
                  <dd className="text-xs">{row.serviceIds.map(serviceName).join(' · ') || '—'}</dd>
                </div>
              </dl>
              <div className="flex justify-end">
                <RowActions onEdit={() => editFromRow(row)} onDelete={() => del.ask(row)} />
              </div>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="rounded-md border border-dashed border-border bg-surface/50 py-10 text-center text-sm text-muted-foreground">
              {tCommon('empty')}
            </li>
          )}
        </ul>
      </SchemePageShell>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? t('dialog.editTitle') : t('dialog.createTitle')}</DialogTitle>
            <DialogDescription>{t('dialog.description')}</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-2">
                <Label>{t('field.name')}</Label>
                <Input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.totalTimes')}</Label>
                <Input
                  value={draft.totalTimes}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, totalTimes: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.price')}</Label>
                <Input
                  value={draft.priceDollars}
                  inputMode="decimal"
                  onChange={(e) => setDraft({ ...draft, priceDollars: e.target.value })}
                  placeholder="398.00"
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.validity')}</Label>
                <Input
                  value={draft.validityDays}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, validityDays: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="col-span-2 space-y-2">
                <Label>{t('field.services')}</Label>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-md border border-border bg-surface p-3">
                  {MOCK_SERVICES.map((svc) => {
                    const chosen = draft.serviceIds.includes(svc.id);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => toggleService(svc.id)}
                        className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                          chosen
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-surface-elev text-foreground-soft hover:border-primary hover:text-primary'
                        }`}
                      >
                        {locale === 'en' ? svc.nameEn : svc.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="tc-active"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="size-4 accent-[var(--color-primary)]"
                />
                <Label htmlFor="tc-active">{tCommon('active')}</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {tCommon('cancel')}
            </Button>
            <Button onClick={save}>{tCommon('save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={del.pending !== null}
        onOpenChange={(open) => !open && del.reset()}
        targetName={del.pending?.name ?? ''}
        onConfirm={() => {
          if (del.pending) {
            store.remove(del.pending.id);
            toast.success(tCommon('deleted'));
            del.reset();
          }
        }}
      />
    </>
  );
}
