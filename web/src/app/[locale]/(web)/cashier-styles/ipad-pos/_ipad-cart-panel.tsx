'use client';

import { useState } from 'react';
import { Minus, Plus, Trash2, UserPlus2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import { MOCK_EMPLOYEES, type MockEmployee } from '@/lib/mocks/cashier';
import { EmployeePickerDialog } from '@/components/cashier/employee-picker';
import type { CartLineItem } from '@/lib/cashier/types';
import type { IpadPosMessages, IpadPosLocale } from './_messages';

interface Props {
  locale: IpadPosLocale;
  msg: IpadPosMessages;
  lines: CartLineItem[];
  onQuantityChange: (lineId: string, qty: number) => void;
  onRemove: (lineId: string) => void;
  onEmployeesChange: (lineId: string, employees: MockEmployee[]) => void;
}

export function IpadCartPanel({
  locale,
  msg,
  lines,
  onQuantityChange,
  onRemove,
  onEmployeesChange,
}: Props) {
  const [editingLine, setEditingLine] = useState<string | null>(null);

  if (lines.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card/50 text-center dark:bg-card/20">
        <span className="text-5xl" aria-hidden>🛒</span>
        <p className="text-base font-medium text-muted-foreground">{msg.cart.empty}</p>
      </div>
    );
  }

  return (
    <>
      <ul className="flex flex-1 flex-col gap-2 overflow-y-auto">
        {lines.map((line) => {
          const lineTotalCents = line.service.priceCents * line.quantity;
          const splitPct =
            line.servingEmployees.length > 0
              ? Math.round(100 / line.servingEmployees.length)
              : 0;

          return (
            <li
              key={line.lineId}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5 dark:bg-card"
            >
              {/* Info */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {locale === 'en' ? line.service.nameEn : line.service.name}
                </p>
                {/* Employee chips */}
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {line.servingEmployees.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setEditingLine(line.lineId)}
                      className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      <UserPlus2 className="size-3" />
                      {msg.cart.pickEmployee}
                    </button>
                  ) : (
                    line.servingEmployees.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => setEditingLine(line.lineId)}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                      >
                        {emp.name}
                        {line.servingEmployees.length > 1 && ` ${splitPct}%`}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Qty stepper — 44px buttons for fat-finger safety */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onQuantityChange(line.lineId, Math.max(1, line.quantity - 1))}
                  aria-label="decrease"
                  className={cn(
                    'flex size-9 items-center justify-center rounded-xl border border-border bg-surface-elev text-foreground-soft transition-colors',
                    'hover:bg-accent active:scale-95'
                  )}
                >
                  <Minus className="size-3.5" />
                </button>
                <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onQuantityChange(line.lineId, line.quantity + 1)}
                  aria-label="increase"
                  className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface-elev text-foreground-soft transition-colors hover:bg-accent active:scale-95"
                >
                  <Plus className="size-3.5" />
                </button>
              </div>

              {/* Line total */}
              <span className="w-16 text-right font-mono text-sm font-bold tabular-nums text-foreground">
                {formatCents(lineTotalCents, locale)}
              </span>

              {/* Remove */}
              <button
                type="button"
                onClick={() => onRemove(line.lineId)}
                aria-label={msg.cart.remove}
                className="flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger active:scale-95"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>

      {editingLine && (
        <EmployeePickerDialog
          open
          onOpenChange={(open) => {
            if (!open) setEditingLine(null);
          }}
          employees={MOCK_EMPLOYEES}
          selected={
            lines.find((l) => l.lineId === editingLine)?.servingEmployees ?? []
          }
          onConfirm={(next) => {
            onEmployeesChange(editingLine, next);
            setEditingLine(null);
          }}
        />
      )}
    </>
  );
}
