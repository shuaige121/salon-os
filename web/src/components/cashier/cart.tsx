'use client';

import { useTranslations } from 'next-intl';
import { Minus, Plus, Trash2, UserPlus2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCents } from '@/lib/money';
import type { CartLineItem } from '@/lib/cashier/types';
import { MOCK_EMPLOYEES, type MockEmployee } from '@/lib/mocks/cashier';
import { EmployeePickerDialog } from './employee-picker';
import { useState } from 'react';
import useSWR from 'swr';
import { isLiveMode, swrApi } from '@/lib/api';

/**
 * Cart list · left panel of the POS. Handles:
 *   - qty +/-
 *   - line remove
 *   - opening the employee picker (1-2 staff, 50/50 split)
 */
export function CartList({
  locale,
  lines,
  onQuantityChange,
  onRemove,
  onEmployeesChange
}: {
  locale: 'zh-CN' | 'en';
  lines: CartLineItem[];
  onQuantityChange: (lineId: string, next: number) => void;
  onRemove: (lineId: string) => void;
  onEmployeesChange: (lineId: string, next: MockEmployee[]) => void;
}) {
  const t = useTranslations('cashier.cart');
  const [editingLine, setEditingLine] = useState<string | null>(null);

  // Live demo: pick from REAL employees so the order's attribution feeds the
  // employee P&L report. Falls back to the sample roster.
  const liveOn = isLiveMode();
  const { data: liveEmps } = useSWR<{
    data: Array<{ id: string; name: string; role: string; primary_store_id: string | null }>;
  }>(liveOn ? '/employees' : null, swrApi);
  const employees: MockEmployee[] = liveEmps?.data
    ? liveEmps.data.map((e) => ({
        id: e.id,
        name: e.name,
        role: (['stylist', 'colourist', 'therapist', 'assistant', 'manager'].includes(e.role)
          ? e.role
          : 'stylist') as MockEmployee['role'],
        storeId: e.primary_store_id ?? ''
      }))
    : MOCK_EMPLOYEES;

  if (lines.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface/50 p-10 text-center text-sm text-muted-foreground">
        <p className="font-display text-2xl italic text-foreground-soft">{t('emptyTitle')}</p>
        <p className="mt-1">{t('emptyHint')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <header className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">
          {t('title')} · {lines.length}
        </h3>
      </header>

      <ul className="flex flex-col gap-2">
        {lines.map((line) => {
          const lineTotalCents = line.service.priceCents * line.quantity;
          const splitPct = line.servingEmployees.length > 0
            ? Math.round(100 / line.servingEmployees.length)
            : 0;
          return (
            <li
              key={line.lineId}
              className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 sm:flex-row sm:items-start"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium text-foreground">
                  {locale === 'en' ? line.service.nameEn : line.service.name}
                </p>
                <p className="font-mono text-xs tabular-nums text-muted-foreground">
                  {formatCents(line.service.priceCents, locale)} × {line.quantity}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {line.servingEmployees.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setEditingLine(line.lineId)}
                      className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      <UserPlus2 className="size-3.5" /> {t('pickEmployee')}
                    </button>
                  ) : (
                    line.servingEmployees.map((emp) => (
                      <Badge
                        key={emp.id}
                        variant="default"
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        onClick={() => setEditingLine(line.lineId)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setEditingLine(line.lineId);
                          }
                        }}
                      >
                        {emp.name}
                        {line.servingEmployees.length > 1 && ` · ${splitPct}%`}
                      </Badge>
                    ))
                  )}
                  {line.servingEmployees.length > 0 && line.servingEmployees.length < 2 && (
                    <button
                      type="button"
                      onClick={() => setEditingLine(line.lineId)}
                      className="text-xs text-primary hover:underline"
                    >
                      + {t('addEmployee')}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => onQuantityChange(line.lineId, Math.max(1, line.quantity - 1))}
                    aria-label={t('decrement')}
                    className="size-8"
                  >
                    <Minus className="size-3.5" />
                  </Button>
                  <span className="w-8 text-center font-mono text-sm tabular-nums">
                    {line.quantity}
                  </span>
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => onQuantityChange(line.lineId, line.quantity + 1)}
                    aria-label={t('increment')}
                    className="size-8"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {formatCents(lineTotalCents, locale)}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => onRemove(line.lineId)}
                    aria-label={t('remove')}
                    className="size-8 text-muted-foreground hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {editingLine && (
        <EmployeePickerDialog
          open
          onOpenChange={(open) => { if (!open) setEditingLine(null); }}
          employees={employees}
          selected={lines.find((l) => l.lineId === editingLine)?.servingEmployees ?? []}
          onConfirm={(next) => {
            onEmployeesChange(editingLine, next);
            setEditingLine(null);
          }}
        />
      )}
    </div>
  );
}
