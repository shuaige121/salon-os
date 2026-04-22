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
import { formatCents, formatBps, parseDollarsToCents } from '@/lib/money';
import type { CardTypeScheme } from '@/lib/mocks/schemes';

type Draft = {
  id?: string;
  name: string;
  faceValueDollars: string;
  giftRatioBps: string;
  validityDays: string;
  active: boolean;
};

const BLANK: Draft = {
  name: '',
  faceValueDollars: '',
  giftRatioBps: '10',
  validityDays: '365',
  active: true
};

export function CardTypePage({
  locale,
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('schemes.cardType');
  const tCommon = useTranslations('schemes.common');
  const store = useSchemeStore<CardTypeScheme>('card-type');
  const del = useDeleteConfirm();

  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const filtered = useMemo(
    () =>
      store.items.filter((row) =>
        row.name.toLowerCase().includes(filter.trim().toLowerCase())
      ),
    [filter, store.items]
  );

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error(tCommon('nameRequired'));
      return;
    }
    const faceValueCents = parseDollarsToCents(draft.faceValueDollars);
    const giftRatioBps = Number(draft.giftRatioBps) || 0;
    const validityDays = Number(draft.validityDays) || 0;

    if (draft.id) {
      store.update(draft.id, {
        name: draft.name,
        faceValueCents,
        giftRatioBps,
        validityDays,
        active: draft.active
      });
      toast.success(tCommon('updated'));
    } else {
      store.create({
        name: draft.name,
        faceValueCents,
        giftRatioBps,
        validityDays,
        active: draft.active
      });
      toast.success(tCommon('created'));
    }
    setDraft(null);
  };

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
        {/* Desktop table */}
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('col.name')}</TableHead>
                <TableHead className="text-right">{t('col.faceValue')}</TableHead>
                <TableHead className="text-right">{t('col.giftRatio')}</TableHead>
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
                    {formatCents(row.faceValueCents, locale)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    +{formatBps(row.giftRatioBps)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.validityDays === 0 ? t('perpetual') : `${row.validityDays} d`}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.active ? 'success' : 'default'}>
                      {row.active ? tCommon('active') : tCommon('inactive')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <RowActions
                      onEdit={() =>
                        setDraft({
                          id: row.id,
                          name: row.name,
                          faceValueDollars: (row.faceValueCents / 100).toFixed(2),
                          giftRatioBps: String(row.giftRatioBps),
                          validityDays: String(row.validityDays),
                          active: row.active
                        })
                      }
                      onDelete={() => del.ask(row)}
                    />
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

        {/* Mobile card list */}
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
                  <dt className="uppercase tracking-wide text-muted-foreground">
                    {t('col.faceValue')}
                  </dt>
                  <dd className="font-mono tabular-nums">
                    {formatCents(row.faceValueCents, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">
                    {t('col.giftRatio')}
                  </dt>
                  <dd className="font-mono tabular-nums">+{formatBps(row.giftRatioBps)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="uppercase tracking-wide text-muted-foreground">
                    {t('col.validity')}
                  </dt>
                  <dd className="font-mono tabular-nums">
                    {row.validityDays === 0 ? t('perpetual') : `${row.validityDays} d`}
                  </dd>
                </div>
              </dl>
              <div className="flex justify-end gap-1">
                <RowActions
                  onEdit={() =>
                    setDraft({
                      id: row.id,
                      name: row.name,
                      faceValueDollars: (row.faceValueCents / 100).toFixed(2),
                      giftRatioBps: String(row.giftRatioBps),
                      validityDays: String(row.validityDays),
                      active: row.active
                    })
                  }
                  onDelete={() => del.ask(row)}
                />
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

      {/* Create / Edit dialog */}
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
                  placeholder={t('field.namePlaceholder')}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.faceValue')}</Label>
                <Input
                  value={draft.faceValueDollars}
                  inputMode="decimal"
                  onChange={(e) => setDraft({ ...draft, faceValueDollars: e.target.value })}
                  placeholder="200.00"
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.giftRatio')}</Label>
                <Input
                  value={draft.giftRatioBps}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, giftRatioBps: e.target.value })}
                  placeholder="20"
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('field.validity')}</Label>
                <Input
                  value={draft.validityDays}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, validityDays: e.target.value })}
                  placeholder="365"
                  className="tabular-nums"
                />
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="active"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="size-4 accent-[var(--color-primary)]"
                />
                <Label htmlFor="active">{tCommon('active')}</Label>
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

