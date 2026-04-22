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
import type { GiftScheme } from '@/lib/mocks/schemes';

type Draft = {
  id?: string;
  name: string;
  pointsCost: string;
  stock: string;
  valueDollars: string;
  active: boolean;
};

const BLANK: Draft = {
  name: '',
  pointsCost: '100',
  stock: '10',
  valueDollars: '0',
  active: true
};

export function GiftPage({
  locale,
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('schemes.gift');
  const tCommon = useTranslations('schemes.common');
  const store = useSchemeStore<GiftScheme>('gift');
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
      pointsCost: Number(draft.pointsCost) || 0,
      stock: Number(draft.stock) || 0,
      valueCents: parseDollarsToCents(draft.valueDollars),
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

  const editFromRow = (row: GiftScheme) =>
    setDraft({
      id: row.id,
      name: row.name,
      pointsCost: String(row.pointsCost),
      stock: String(row.stock),
      valueDollars: (row.valueCents / 100).toFixed(2),
      active: row.active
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
                <TableHead className="text-right">{t('col.pointsCost')}</TableHead>
                <TableHead className="text-right">{t('col.stock')}</TableHead>
                <TableHead className="text-right">{t('col.value')}</TableHead>
                <TableHead>{t('col.status')}</TableHead>
                <TableHead className="w-0 text-right">{tCommon('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {row.pointsCost}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {row.stock}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatCents(row.valueCents, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.active ? 'success' : row.stock === 0 ? 'danger' : 'default'}>
                      {row.stock === 0
                        ? tCommon('outOfStock')
                        : row.active
                          ? tCommon('active')
                          : tCommon('inactive')}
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
                <Badge variant={row.active ? 'success' : row.stock === 0 ? 'danger' : 'default'}>
                  {row.stock === 0
                    ? tCommon('outOfStock')
                    : row.active
                      ? tCommon('active')
                      : tCommon('inactive')}
                </Badge>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-xs text-foreground-soft">
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.pointsCost')}</dt>
                  <dd className="font-mono tabular-nums">{row.pointsCost}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.stock')}</dt>
                  <dd className="font-mono tabular-nums">{row.stock}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.value')}</dt>
                  <dd className="font-mono tabular-nums">{formatCents(row.valueCents, locale)}</dd>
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
        <DialogContent>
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
                <Label>{t('field.pointsCost')}</Label>
                <Input
                  value={draft.pointsCost}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, pointsCost: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.stock')}</Label>
                <Input
                  value={draft.stock}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, stock: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="col-span-2 space-y-2">
                <Label>{t('field.value')}</Label>
                <Input
                  value={draft.valueDollars}
                  inputMode="decimal"
                  onChange={(e) => setDraft({ ...draft, valueDollars: e.target.value })}
                  placeholder="80.00"
                  className="tabular-nums"
                />
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="gf-active"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="size-4 accent-[var(--color-primary)]"
                />
                <Label htmlFor="gf-active">{tCommon('active')}</Label>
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
