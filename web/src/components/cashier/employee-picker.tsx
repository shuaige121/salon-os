'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Search } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import type { CashierEmployee } from '@/lib/cashier/types';

/**
 * Pick 1-2 serving employees per cart line · auto 50/50 when two selected.
 * Enforces the max=2 rule at UI level.
 */
export function EmployeePickerDialog({
  open,
  onOpenChange,
  employees,
  selected,
  onConfirm
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: CashierEmployee[];
  selected: CashierEmployee[];
  onConfirm: (next: CashierEmployee[]) => void;
}) {
  const t = useTranslations('cashier.employee');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<CashierEmployee[]>(selected);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.name.toLowerCase().includes(q) || e.role.toLowerCase().includes(q)
    );
  }, [employees, query]);

  const toggle = (emp: CashierEmployee) => {
    setDraft((curr) => {
      const exists = curr.find((e) => e.id === emp.id);
      if (exists) return curr.filter((e) => e.id !== emp.id);
      if (curr.length >= 2) return [curr[1], emp].filter((e): e is CashierEmployee => !!e);
      return [...curr, emp];
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
            autoFocus
          />
        </div>

        <ul className="flex max-h-80 flex-col divide-y divide-border/50 overflow-y-auto rounded-md border border-border">
          {filtered.map((emp) => {
            const isSelected = draft.some((e) => e.id === emp.id);
            return (
              <li key={emp.id}>
                <button
                  type="button"
                  onClick={() => toggle(emp)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors',
                    isSelected ? 'bg-accent' : 'hover:bg-accent/60'
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                      {emp.name.slice(0, 1)}
                    </span>
                    <span>
                      <span className="block text-sm font-medium text-foreground">{emp.name}</span>
                      <span className="block text-xs text-muted-foreground">{employeeRoleLabel(emp.role, t)}</span>
                    </span>
                  </span>
                  {isSelected && <Check className="size-4 text-primary" />}
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">{t('empty')}</li>
          )}
        </ul>

        <p className="text-xs text-muted-foreground">
          {t('pickedCount', { count: draft.length })}
          {draft.length === 2 && ` · ${t('splitHint')}`}
        </p>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('cancel')}
          </Button>
          <Button onClick={() => onConfirm(draft)} disabled={draft.length === 0}>
            {t('confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function employeeRoleLabel(
  role: CashierEmployee['role'],
  t: ReturnType<typeof useTranslations>
): string {
  if (role === 'staff') return role;
  return t(`role.${role}` as Parameters<typeof t>[0]);
}
