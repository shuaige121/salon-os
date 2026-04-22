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
import { formatBps } from '@/lib/money';
import type {
  CommissionOrderType,
  CommissionRole,
  CommissionScheme
} from '@/lib/mocks/schemes';

const ROLES: CommissionRole[] = ['stylist', 'colourist', 'therapist', 'assistant', 'manager'];
const ORDER_TYPES: CommissionOrderType[] = ['consume_member', 'consume_walkin', 'topup', 'times_card_sale'];

type Draft = {
  id?: string;
  name: string;
  role: CommissionRole;
  orderType: CommissionOrderType;
  rateBps: string;
  active: boolean;
};

const BLANK: Draft = {
  name: '',
  role: 'stylist',
  orderType: 'consume_member',
  rateBps: '600',
  active: true
};

export function CommissionPage({
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('schemes.commission');
  const tRole = useTranslations('schemes.commission.role');
  const tOrder = useTranslations('schemes.commission.orderType');
  const tCommon = useTranslations('schemes.common');
  const store = useSchemeStore<CommissionScheme>('commission');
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
      role: draft.role,
      orderType: draft.orderType,
      rateBps: Number(draft.rateBps) || 0,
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

  const editFromRow = (row: CommissionScheme) =>
    setDraft({
      id: row.id,
      name: row.name,
      role: row.role,
      orderType: row.orderType,
      rateBps: String(row.rateBps),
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
                <TableHead>{t('col.role')}</TableHead>
                <TableHead>{t('col.orderType')}</TableHead>
                <TableHead className="text-right">{t('col.rate')}</TableHead>
                <TableHead>{t('col.status')}</TableHead>
                <TableHead className="w-0 text-right">{tCommon('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{tRole(row.role as Parameters<typeof tRole>[0])}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-foreground-soft">
                    {tOrder(row.orderType as Parameters<typeof tOrder>[0])}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatBps(row.rateBps)}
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
              <dl className="grid grid-cols-2 gap-2 text-xs text-foreground-soft">
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.role')}</dt>
                  <dd>{tRole(row.role as Parameters<typeof tRole>[0])}</dd>
                </div>
                <div>
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.rate')}</dt>
                  <dd className="font-mono tabular-nums">{formatBps(row.rateBps)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="uppercase tracking-wide text-muted-foreground">{t('col.orderType')}</dt>
                  <dd>{tOrder(row.orderType as Parameters<typeof tOrder>[0])}</dd>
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
                <Label>{t('field.role')}</Label>
                <Select
                  value={draft.role}
                  onValueChange={(v) => setDraft({ ...draft, role: v as CommissionRole })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {tRole(role as Parameters<typeof tRole>[0])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t('field.orderType')}</Label>
                <Select
                  value={draft.orderType}
                  onValueChange={(v) =>
                    setDraft({ ...draft, orderType: v as CommissionOrderType })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORDER_TYPES.map((ot) => (
                      <SelectItem key={ot} value={ot}>
                        {tOrder(ot as Parameters<typeof tOrder>[0])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2 space-y-2">
                <Label>{t('field.rate')}</Label>
                <Input
                  value={draft.rateBps}
                  inputMode="numeric"
                  onChange={(e) => setDraft({ ...draft, rateBps: e.target.value })}
                  placeholder="600"
                  className="tabular-nums"
                />
                <p className="text-xs text-muted-foreground">{t('rateHint')}</p>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="cm-active"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                  className="size-4 accent-[var(--color-primary)]"
                />
                <Label htmlFor="cm-active">{tCommon('active')}</Label>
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
