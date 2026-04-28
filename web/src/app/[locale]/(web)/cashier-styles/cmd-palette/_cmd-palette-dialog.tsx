'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ShoppingCart,
  User2,
  Zap,
  CreditCard,
  Trash2,
  UserPlus2,
  QrCode,
  Receipt,
  Check,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import {
  MOCK_CUSTOMERS,
  MOCK_SERVICES,
  searchCustomers,
  type MockCustomer,
  type MockServiceItem,
} from '@/lib/mocks/cashier';
import type { CartLineItem, DocumentKind } from '@/lib/cashier/types';
import type { CmdPaletteLocale, CmdPaletteMessages } from './_messages';

// ── Types ──────────────────────────────────────────────────────────────────

type ItemKind = 'service' | 'customer' | 'action';

interface PaletteItem {
  id: string;
  kind: ItemKind;
  label: string;
  sublabel?: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  service?: MockServiceItem;
  customer?: MockCustomer;
  action?: () => void;
}

// ── Component ──────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  locale: CmdPaletteLocale;
  msg: CmdPaletteMessages;
  cart: CartLineItem[];
  customer: MockCustomer | null;
  docKind: DocumentKind;
  onAddService: (service: MockServiceItem) => void;
  onSelectCustomer: (customer: MockCustomer | null) => void;
  onSetDocKind: (kind: DocumentKind) => void;
  onPay: () => void;
  onClearCart: () => void;
  onClockQr: () => void;
  onReceipt: () => void;
}

export function CmdPaletteDialog({
  open,
  onClose,
  locale,
  msg,
  cart,
  customer,
  docKind,
  onAddService,
  onSelectCustomer,
  onSetDocKind,
  onPay,
  onClearCart,
  onClockQr,
  onReceipt,
}: Props) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Reset on open
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      // Small rAF so the dialog is mounted before we focus
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Build palette items
  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    // Actions always available
    const actions: PaletteItem[] = [
      {
        id: 'act_pay',
        kind: 'action',
        label: msg.actions.pay,
        hint: msg.actions.payHint,
        icon: CreditCard,
        action: () => { onPay(); onClose(); },
      },
      {
        id: 'act_walkin',
        kind: 'action',
        label: msg.actions.walkin,
        hint: msg.actions.walkinHint,
        icon: UserPlus2,
        action: () => {
          onSelectCustomer({
            id: 'walkin',
            name: msg.customer.walkin,
            mobile: '',
            balanceCents: 0,
            timesCardBalance: 0,
            lastVisit: '',
            tags: ['newbie'],
          } as MockCustomer);
          onClose();
        },
      },
      {
        id: 'act_clear',
        kind: 'action',
        label: msg.actions.clearCart,
        hint: msg.actions.clearCartHint,
        icon: Trash2,
        action: () => { onClearCart(); onClose(); },
      },
      {
        id: 'act_qr',
        kind: 'action',
        label: msg.actions.clockQr,
        hint: msg.actions.clockQrHint,
        icon: QrCode,
        action: () => { onClockQr(); onClose(); },
      },
      {
        id: 'act_receipt',
        kind: 'action',
        label: msg.actions.receipt,
        hint: msg.actions.receiptHint,
        icon: Receipt,
        action: () => { onReceipt(); onClose(); },
      },
      // Doc kind switches
      ...(['consume', 'topup', 'open_card', 'times_card_sale'] as DocumentKind[])
        .filter((k) => k !== docKind)
        .map((k) => ({
          id: `act_switch_${k}`,
          kind: 'action' as ItemKind,
          label: docKindSwitchLabel(k, msg),
          icon: ChevronRight,
          action: () => { onSetDocKind(k); onClose(); },
        })),
    ];

    // Services
    const matchedServices: PaletteItem[] = (
      q
        ? MOCK_SERVICES.filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.nameEn.toLowerCase().includes(q) ||
              s.category.includes(q)
          )
        : MOCK_SERVICES.slice(0, 8)
    ).map((s) => ({
      id: `svc_${s.id}`,
      kind: 'service' as ItemKind,
      label: locale === 'zh-CN' ? s.name : s.nameEn,
      sublabel: formatCents(s.priceCents, locale),
      icon: ShoppingCart,
      service: s,
      action: () => { onAddService(s); onClose(); },
    }));

    // Customers
    const matchedCustomers: PaletteItem[] = (
      q ? searchCustomers(q) : MOCK_CUSTOMERS.slice(0, 5)
    ).map((c) => ({
      id: `cu_${c.id}`,
      kind: 'customer' as ItemKind,
      label: c.name,
      sublabel: `${c.mobile} · ${formatCents(c.balanceCents, locale)}`,
      icon: User2,
      customer: c,
      action: () => { onSelectCustomer(c); onClose(); },
    }));

    // When there's a query: interleave in relevance order
    if (q) {
      const matchedActions = actions.filter((a) =>
        a.label.toLowerCase().includes(q)
      );
      return [...matchedServices, ...matchedCustomers, ...matchedActions];
    }

    return [...actions, ...matchedServices, ...matchedCustomers];
  }, [query, locale, msg, docKind, onAddService, onSelectCustomer, onSetDocKind, onPay, onClearCart, onClockQr, onReceipt, onClose]);

  // Clamp activeIdx when items change
  useEffect(() => {
    setActiveIdx((i) => Math.min(i, Math.max(0, items.length - 1)));
  }, [items.length]);

  // Keyboard nav
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + items.length) % items.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        items[activeIdx]?.action?.();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    },
    [items, activeIdx, onClose]
  );

  // Scroll active item into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  if (!open) return null;

  // Section grouping for display
  const grouped = groupItems(items, msg, query.trim() !== '');

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] transition-opacity duration-150"
        onClick={onClose}
        aria-hidden
      />

      {/* Palette modal */}
      <div
        role="dialog"
        aria-modal
        aria-label={msg.placeholder}
        className={cn(
          'fixed left-1/2 top-[12vh] z-50 w-full max-w-xl -translate-x-1/2',
          'rounded-xl border border-neutral-200 bg-white shadow-2xl',
          'dark:border-neutral-800 dark:bg-neutral-900',
          'flex flex-col overflow-hidden',
          'transition-all duration-150',
          'max-h-[72vh]'
        )}
      >
        {/* Search input row */}
        <div className="flex shrink-0 items-center gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <Search className="size-4 shrink-0 text-neutral-400 dark:text-neutral-500" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIdx(0); }}
            onKeyDown={handleKeyDown}
            placeholder={msg.placeholder}
            className={cn(
              'flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-400',
              'dark:text-neutral-100 dark:placeholder:text-neutral-600'
            )}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="hidden rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-500 sm:block">
            ESC
          </kbd>
        </div>

        {/* Results list */}
        <div
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"
        >
          {grouped.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-500">
              {msg.noResults}
            </p>
          ) : (
            grouped.map(({ section, sectionItems }) => {
              return (
                <div key={section} className="mb-1">
                  <p className="px-4 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-600">
                    {section}
                  </p>
                  {sectionItems.map((item) => {
                    const Icon = item.icon;
                    const globalIdx = items.indexOf(item);
                    const isActive = globalIdx === activeIdx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-idx={globalIdx}
                        onMouseEnter={() => setActiveIdx(globalIdx)}
                        onClick={() => item.action?.()}
                        className={cn(
                          'flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm',
                          'transition-colors duration-75',
                          isActive
                            ? 'bg-neutral-100 dark:bg-neutral-800'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                        )}
                        aria-selected={isActive}
                      >
                        {/* Icon */}
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-md',
                            isActive
                              ? 'bg-neutral-200 text-neutral-800 dark:bg-neutral-700 dark:text-neutral-200'
                              : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-500'
                          )}
                        >
                          <Icon className="size-3.5" aria-hidden />
                        </span>

                        {/* Label + sublabel */}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-neutral-900 dark:text-neutral-100">
                            {item.label}
                          </span>
                          {item.sublabel && (
                            <span className="block truncate text-xs tabular-nums text-neutral-500 dark:text-neutral-500">
                              {item.sublabel}
                            </span>
                          )}
                        </span>

                        {/* In-cart badge */}
                        {item.service && cart.some((l) => l.service.id === item.service!.id) && (
                          <Check className="size-3.5 shrink-0 text-emerald-500" aria-label="in cart" />
                        )}

                        {/* Selected customer badge */}
                        {item.customer && customer?.id === item.customer.id && (
                          <Check className="size-3.5 shrink-0 text-blue-500" aria-label="selected" />
                        )}

                        {/* Keyboard hint */}
                        {item.hint && (
                          <kbd className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                            {item.hint}
                          </kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer status bar */}
        <div className="flex shrink-0 items-center justify-between border-t border-neutral-200 px-4 py-2 dark:border-neutral-800">
          <span className="text-[11px] text-neutral-400 dark:text-neutral-600">
            ↑↓ {locale === 'zh-CN' ? '导航' : 'navigate'} &nbsp;·&nbsp; ↵ {locale === 'zh-CN' ? '确认' : 'confirm'}
          </span>
          <span className="text-[11px] tabular-nums text-neutral-400 dark:text-neutral-600">
            {items.length} {locale === 'zh-CN' ? '条结果' : 'results'}
          </span>
        </div>
      </div>
    </>
  );
}

// ── helpers ────────────────────────────────────────────────────────────────

const DOC_KIND_ACTION_KEY: Record<DocumentKind, keyof CmdPaletteMessages['actions']> = {
  consume: 'switchConsume',
  topup: 'switchTopup',
  open_card: 'switchOpenCard',
  times_card_sale: 'switchTimesCard',
};

function docKindSwitchLabel(k: DocumentKind, msg: CmdPaletteMessages): string {
  return msg.actions[DOC_KIND_ACTION_KEY[k]];
}

function groupItems(
  items: PaletteItem[],
  msg: CmdPaletteMessages,
  hasQuery: boolean
): { section: string; sectionItems: PaletteItem[] }[] {
  if (hasQuery) {
    // When searching, show a flat "Results" group
    if (items.length === 0) return [];
    return [{ section: hasQuery ? '' : msg.sections.actions, sectionItems: items }];
  }

  const order: { key: ItemKind; label: string }[] = [
    { key: 'action', label: msg.sections.actions },
    { key: 'service', label: msg.sections.services },
    { key: 'customer', label: msg.sections.customers },
  ];

  return order
    .map(({ key, label }) => ({
      section: label,
      sectionItems: items.filter((i) => i.kind === key),
    }))
    .filter((g) => g.sectionItems.length > 0);
}
