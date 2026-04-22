'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SchemesTabs } from './schemes-tabs';

/**
 * Cosmetic shell shared by every `/schemes/*` page. Provides:
 *   - top tabs
 *   - page title + count badge
 *   - filter input (server-free, controlled by parent)
 *   - "new" button — action comes from parent
 */
export function SchemePageShell({
  title,
  subtitle,
  total,
  filter,
  onFilterChange,
  onCreate,
  children
}: {
  title: string;
  subtitle?: string;
  total: number;
  filter: string;
  onFilterChange: (next: string) => void;
  onCreate: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('schemes.common');

  return (
    <div className="flex flex-col gap-5 px-4 py-6 lg:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">{title}</h1>
        {subtitle && <p className="text-sm text-foreground-soft">{subtitle}</p>}
      </header>

      <SchemesTabs />

      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface/50 px-3 py-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={filter}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder={t('filterPlaceholder')}
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {t('count', { n: total })}
          </span>
          <Button onClick={onCreate} className="gap-1.5">
            <Plus className="size-4" /> {t('new')}
          </Button>
        </div>
      </div>

      {children}
    </div>
  );
}

// ── Delete confirm helper hook shared across the 6 sub-pages ─────────────

export function useDeleteConfirm() {
  const [pending, setPending] = useState<{ id: string; name: string } | null>(null);
  return {
    pending,
    ask: (row: { id: string; name: string }) => setPending(row),
    reset: () => setPending(null)
  };
}

/** Reusable row-level edit / delete action stack. */
export function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button size="icon" variant="ghost" className="size-8" onClick={onEdit}>
        <Pencil className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-8 text-muted-foreground hover:text-danger"
        onClick={onDelete}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
