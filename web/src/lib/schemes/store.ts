'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  MOCK_CARD_TYPES,
  MOCK_TIMES_CARDS,
  MOCK_COMMISSION,
  MOCK_INTEGRAL,
  MOCK_COUPONS,
  MOCK_GIFTS,
  SCHEME_STORAGE_PREFIX,
  type SchemeSlug
} from '@/lib/mocks/schemes';
import { isLiveMode, apiFetch } from '@/lib/api';

/**
 * Poor-man's persistent store. Hydrate from localStorage on mount, commit
 * writes synchronously, notify listeners through a window-level event so two
 * tabs (or two hooks in the same page) stay in sync.
 *
 * SWR-style API without the network layer — the `mutate` semantics match so
 * switching to a real `fetch` fetcher in Phase 2 is a drop-in.
 */
const initialBySlug: Record<SchemeSlug, unknown[]> = {
  'card-type': MOCK_CARD_TYPES,
  'times-card': MOCK_TIMES_CARDS,
  commission: MOCK_COMMISSION,
  integral: MOCK_INTEGRAL,
  coupon: MOCK_COUPONS,
  gift: MOCK_GIFTS
};

const STORAGE_EVENT = 'salon-os:scheme-change';

function storageKey(slug: SchemeSlug) {
  return `${SCHEME_STORAGE_PREFIX}${slug}`;
}

function readSafely<T>(slug: SchemeSlug, fallback: T[]): T[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T[];
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeSafely<T>(slug: SchemeSlug, data: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(slug), JSON.stringify(data));
    window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { slug } }));
  } catch {
    // ignore quota errors — dev environments are fine
  }
}

export interface SchemeStore<T extends { id: string }> {
  items: T[];
  /** true while we haven't yet reconciled with localStorage */
  isHydrating: boolean;
  create: (item: Omit<T, 'id'>) => T;
  update: (id: string, patch: Partial<T>) => void;
  remove: (id: string) => void;
  replace: (items: T[]) => void;
}

/**
 * Typed wrapper — pass the slug and the generic item type.
 *
 * Example:
 * ```
 * const { items, create, update, remove } = useSchemeStore<CardTypeScheme>('card-type');
 * ```
 */
export function useSchemeStore<T extends { id: string }>(slug: SchemeSlug): SchemeStore<T> {
  const fallback = (initialBySlug[slug] ?? []) as T[];
  const [items, setItems] = useState<T[]>(fallback);
  const [isHydrating, setHydrating] = useState(true);

  // Initial hydrate + subscribe to change events across hooks. In live demo mode
  // the source of truth is the backend (/schemes); otherwise localStorage.
  useEffect(() => {
    let cancelled = false;
    if (isLiveMode()) {
      apiFetch<{ data: Array<{ id: string; data_json: Record<string, unknown> }> }>(
        `/schemes?kind=${encodeURIComponent(slug)}`
      )
        .then((res) => {
          if (cancelled) return;
          setItems(res.data.map((r) => ({ ...(r.data_json as object), id: r.id }) as T));
          setHydrating(false);
        })
        .catch(() => {
          if (cancelled) return;
          setItems(readSafely<T>(slug, fallback));
          setHydrating(false);
        });
    } else {
      setItems(readSafely<T>(slug, fallback));
      setHydrating(false);
    }
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ slug: SchemeSlug }>).detail;
      if (!detail || detail.slug !== slug) return;
      setItems(readSafely<T>(slug, fallback));
    };
    window.addEventListener(STORAGE_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(STORAGE_EVENT, onChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const replace = useCallback(
    (next: T[]) => {
      writeSafely(slug, next);
      setItems(next);
    },
    [slug]
  );

  const create = useCallback<SchemeStore<T>['create']>(
    (draft) => {
      const id = `${slug}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const row = { ...(draft as T), id } as T;
      const next = [row, ...items];
      setItems(next);
      if (isLiveMode()) {
        apiFetch('/schemes', {
          method: 'POST',
          body: JSON.stringify({ id, kind: slug, name: (row as { name?: string }).name ?? slug, data: row })
        }).catch(() => undefined);
      } else {
        writeSafely(slug, next);
      }
      return row;
    },
    [items, slug]
  );

  const update = useCallback<SchemeStore<T>['update']>(
    (id, patch) => {
      const next = items.map((row) => (row.id === id ? { ...row, ...patch } : row));
      setItems(next);
      if (isLiveMode()) {
        const updated = next.find((r) => r.id === id);
        apiFetch(`/schemes/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: (updated as { name?: string } | undefined)?.name, data: updated })
        }).catch(() => undefined);
      } else {
        writeSafely(slug, next);
      }
    },
    [items, slug]
  );

  const remove = useCallback<SchemeStore<T>['remove']>(
    (id) => {
      const next = items.filter((row) => row.id !== id);
      setItems(next);
      if (isLiveMode()) {
        apiFetch(`/schemes/${id}`, { method: 'DELETE' }).catch(() => undefined);
      } else {
        writeSafely(slug, next);
      }
    },
    [items, slug]
  );

  return { items, isHydrating, create, update, remove, replace };
}
