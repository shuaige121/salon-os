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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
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
import { formatBps, formatCents, parseDollarsToCents } from '@/lib/money';
import { MOCK_SERVICES } from '@/lib/mocks/cashier';
import type { CouponKind, CouponScheme } from '@/lib/mocks/schemes';

const KINDS: CouponKind[] = ['discount', 'voucher', 'project'];

type Draft = {
  id?: string;
  name: string;
  kind: CouponKind;
  /** stored as string for editing fidelity */
  value: string;
  thresholdDollars: string;
  serviceIds: string[];
  validityDays: string;
  active: boolean;
};

const BLANK: Draft = {
  name: '',
  kind: 'discount',
  value: '1000',
  thresholdDollars: '',
  serviceIds: [],
  validityDays: '30',
  active: true
};

export function CouponPage({
  locale,
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('schemes.coupon');
  const tKind = useTranslations('schemes.coupon.kind');
  const tCommon = useTranslations('schemes.common');
  const store = useSchemeStore<CouponScheme>('coupon');
  const del = useDeleteConfirm();
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const filtered = useMemo(
    () => store.items.filter((r) => r.name.toLowerCase().includes(filter.trim().toLowerCase())),
    [filter, store.items]
  );

  const renderValue = (row: CouponScheme) => {
    if (row.kind === 'discount') return formatBps(row.value);
    if (row.kind === 'voucher') return formatCents(row.value, locale);
    return t('projectQty', { n: row.value });
  };

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error(tCommon('nameRequired'));
      return;
    }
    const numericValue = Number(draft.value) || 0;
    const payload: Omit<CouponScheme, 'id'> = {
      name: draft.name,
      kind: draft.kind,
      // Voucher value is already in cents (field hint: "5000 = $50") — store it
      // directly. The old parseDollarsToCents(value/100) round-trip was a fragile
      // no-op that silently mutated non-integer input. Clamp negatives on all kinds.
      value: draft.kind === 'voucher' ? Math.max(0, Math.round(numericValue)) : Math.max(0, numericValue),
      thresholdCents: parseDollarsToCents(draft.thresholdDollars),
      serviceIds: draft.kind === 'project' ? draft.serviceIds : [],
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

  const editFromRow = (row: CouponScheme) =>
    setDraft({
      id: row.id,
      name: row.name,
      kind: row.kind,
      value: String(row.value),
      thresholdDollars: (row.thresholdCents / 100).toFixed(2),
      serviceIds: row.serviceIds,
      validityDays: String(row.validityDays),
      active: row.active
    });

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
                <TableHead>{t('col.kind')}</TableHead>
                <TableHead className="text-right">{t('col.value')}</TableHead>
                <TableHead className="text-right">{t('col.threshold')}</TableHead>
                <TableHead className="text-right">{t('col.validity')}</TableHead>
                <TableHead>{t('col.status')}</TableHead>
                <TableHead className="w-0 text-right">{tCommon('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{tKind(row.kind as Parameters<typeof tKind>[0])}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {renderValue(row)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {row.thresholdCents > 0 ? formatCents(row.thresholdCents, locale) : '—'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.validityDays} d</TableCell>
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
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.kind')}</dt>
                  <dd>{tKind(row.kind as Parameters<typeof tKind>[0])}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.value')}</dt>
                  <dd className="font-mono tabular-nums">{renderValue(row)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.threshold')}</dt>
                  <dd className="font-mono tabular-nums">
                    {row.thresholdCents > 0 ? formatCents(row.thresholdCents, locale) : '—'}
                  </dd>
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
                <Label>{t('field.kind')}</Label>
                <Select
                  value={draft.kind}
                  onValueChange={(v) => setDraft({ ...draft, kind: v as CouponKind })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {tKind(k as Parameters<typeof tKind>[0])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t('field.value')}</Label>
                <Input
                  value={draft.value}
                  inputMode="decimal"
                  onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                  className="tabular-nums"
                />
                <p className="text-xs text-muted-foreground">{t(`valueHint.${draft.kind}`)}</p>
              </div>
              <div className="space-y-2">
                <Label>{t('field.threshold')}</Label>
                <Input
                  value={draft.thresholdDollars}
                  inputMode="decimal"
                  onChange={(e) => setDraft({ ...draft, thresholdDollars: e.target.value })}
                  placeholder="0.00"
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
              {draft.kind === 'project' && (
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
              )}
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="co-active"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="size-4 accent-[var(--color-primary)]"
                />
                <Label htmlFor="co-active">{tCommon('active')}</Label>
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
