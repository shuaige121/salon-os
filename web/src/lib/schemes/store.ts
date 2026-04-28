'use client';

export type SchemeSlug = 'card-type' | 'times-card' | 'commission' | 'integral' | 'coupon' | 'gift';

export interface SchemeStore<T extends { id: string }> {
  items: T[];
  isHydrating: boolean;
  create: (item: Omit<T, 'id'>) => T;
  update: (id: string, patch: Partial<T>) => void;
  remove: (id: string) => void;
  replace: (items: T[]) => void;
}

export function useSchemeStore<T extends { id: string }>(_slug: SchemeSlug): SchemeStore<T> {
  const fail = (): never => {
    throw new Error('Scheme local store is disabled. Use a real API-backed scheme endpoint.');
  };
  return {
    items: [],
    isHydrating: false,
    create: fail,
    update: fail,
    remove: fail,
    replace: fail
  };
}
