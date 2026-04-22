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
import type { CommissionOrderType, IntegralScheme } from '@/lib/mocks/schemes';

const ORDER_TYPES: CommissionOrderType[] = ['consume_member', 'consume_walkin', 'topup', 'times_card_sale'];

type Draft = {
  id?: string;
  name: string;
  spendDollars: string;
  earnPoints: string;
  redeemCents: string;
  orderTypes: CommissionOrderType[];
  active: boolean;
};

const BLANK: Draft = {
  name: '',
  spendDollars: '1.00',
  earnPoints: '1',
  redeemCents: '1',
  orderTypes: ['consume_member'],
  active: true
};

export function IntegralPage({
  locale,
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('schemes.integral');
  const tOrder = useTranslations('schemes.commission.orderType');
  const tCommon = useTranslations('schemes.common');
  const store = useSchemeStore<IntegralScheme>('integral');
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
      spendCents: parseDollarsToCents(draft.spendDollars),
      earnPoints: Number(draft.earnPoints) || 0,
      redeemCents: Number(draft.redeemCents) || 0,
      orderTypes: draft.orderTypes,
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

  const editFromRow = (row: IntegralScheme) =>
    setDraft({
      id: row.id,
      name: row.name,
      spendDollars: (row.spendCents / 100).toFixed(2),
      earnPoints: String(row.earnPoints),
      redeemCents: String(row.redeemCents),
      orderTypes: row.orderTypes,
      active: row.active
    });

  const toggleOrderType = (ot: CommissionOrderType) =>
    setDraft((d) => {
      if (!d) return d;
      return {
        ...d,
        orderTypes: d.orderTypes.includes(ot)
          ? d.orderTypes.filter((x) => x !== ot)
          : [...d.orderTypes, ot]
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
                <TableHead>{t('col.earnRule')}</TableHead>
                <TableHead className="text-right">{t('col.redeemRate')}</TableHead>
                <TableHead>{t('col.orderTypes')}</TableHead>
                <TableHead>{t('col.status')}</TableHead>
                <TableHead className="w-0 text-right">{tCommon('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="tabular-nums text-sm text-foreground-soft">
                    {t('earnRuleDesc', {
                      spend: formatCents(row.spendCents, locale),
                      earn: row.earnPoints
                    })}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {t('redeemDesc', { cents: row.redeemCents })}
                  </TableCell>
                  <TableCell className="text-xs text-foreground-soft">
                    {row.orderTypes
                      .map((ot) => tOrder(ot as Parameters<typeof tOrder>[0]))
                      .join(' · ')}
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
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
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
              <p className="text-xs tabular-nums text-foreground-soft">
                {t('earnRuleDesc', {
                  spend: formatCents(row.spendCents, locale),
                  earn: row.earnPoints
                })}{' '}
                · {t('redeemDesc', { cents: row.redeemCents })}
              </p>
              <p className="text-xs text-muted-foreground">
                {row.orderTypes
                  .map((ot) => tOrder(ot as Parameters<typeof tOrder>[0]))
                  .join(' · ')}
              </p>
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
                <Label>{t('field.spend')}</Label>
                <Input
                  value={draft.spendDollars}
                  inputMode="decimal"
                  onChange={(e) => setDraft({ ...draft, spendDollars: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.earnPoints')}</Label>
                <Input
                  value={draft.earnPoints}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, earnPoints: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="col-span-2 space-y-2">
                <Label>{t('field.redeemCents')}</Label>
                <Input
                  value={draft.redeemCents}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, redeemCents: e.target.value })}
                  className="tabular-nums"
                />
                <p className="text-xs text-muted-foreground">{t('redeemHint')}</p>
              </div>
              <div className="col-span-2 space-y-2">
                <Label>{t('field.orderTypes')}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {ORDER_TYPES.map((ot) => {
                    const chosen = draft.orderTypes.includes(ot);
                    return (
                      <button
                        key={ot}
                        type="button"
                        onClick={() => toggleOrderType(ot)}
                        className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                          chosen
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-surface-elev text-foreground-soft hover:border-primary hover:text-primary'
                        }`}
                      >
                        {tOrder(ot as Parameters<typeof tOrder>[0])}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="ig-active"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="size-4 accent-[var(--color-primary)]"
                />
                <Label htmlFor="ig-active">{tCommon('active')}</Label>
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
