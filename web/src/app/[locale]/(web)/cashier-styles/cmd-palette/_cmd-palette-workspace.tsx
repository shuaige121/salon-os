'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Command,
  QrCode,
  Receipt,
  ShoppingCart,
  User2,
  X,
  Minus,
  Plus,
  CreditCard,
  ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import { ClockQrDialog } from '@/components/cashier/clock-qr-dialog';
import type { CartLineItem, DocumentKind, PaymentEntry } from '@/lib/cashier/types';
import type { MockCustomer, MockServiceItem } from '@/lib/mocks/cashier';
import { CmdPaletteDialog } from './_cmd-palette-dialog';
import { getMsg, type CmdPaletteLocale } from './_messages';

interface Props {
  locale: CmdPaletteLocale;
}

const DOC_KIND_CYCLE: DocumentKind[] = ['consume', 'topup', 'open_card', 'times_card_sale'];

export function CmdPaletteWorkspace({ locale }: Props) {
  const msg = getMsg(locale);

  // ── State ────────────────────────────────────────────────────────────────
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [customer, setCustomer] = useState<MockCustomer | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [docKind, setDocKind] = useState<DocumentKind>('consume');

  const [lastPayments, setLastPayments] = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn] = useState('');
  const [lastCreatedAt, setLastCreatedAt] = useState('');
  const [lastCartSnapshot, setLastCartSnapshot] = useState<CartLineItem[]>([]);
  const [lastTotalCents, setLastTotalCents] = useState(0);

  // ── Derived ──────────────────────────────────────────────────────────────
  const subtotalCents = useMemo(
    () => cart.reduce((sum, l) => sum + l.service.priceCents * l.quantity, 0),
    [cart]
  );
  const itemCount = cart.reduce((n, l) => n + l.quantity, 0);

  // ── Cart ops ─────────────────────────────────────────────────────────────
  const addService = useCallback((service: MockServiceItem) => {
    setCart((curr) => {
      const existing = curr.find((l) => l.service.id === service.id);
      if (existing) {
        return curr.map((l) =>
          l.lineId === existing.lineId ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      const lineId = `cmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      return [...curr, { lineId, service, quantity: 1, servingEmployees: [] }];
    });
  }, []);

  const changeQty = useCallback((lineId: string, delta: number) => {
    setCart((curr) =>
      curr
        .map((l) => (l.lineId === lineId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
  }, []);

  const removeLine = useCallback((lineId: string) => {
    setCart((curr) => curr.filter((l) => l.lineId !== lineId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    toast.info(locale === 'zh-CN' ? '购物车已清空' : 'Cart cleared');
  }, [locale]);

  // ── Payment ──────────────────────────────────────────────────────────────
  const openPayment = useCallback(() => {
    if (cart.length === 0) {
      toast.error(msg.pay.empty);
      return;
    }
    setPayOpen(true);
  }, [cart.length, msg.pay.empty]);

  const confirmPayment = useCallback(
    (entries: PaymentEntry[]) => {
      const sn = generateOrderSn();
      const when = formatOrderStamp(locale);
      setLastCartSnapshot(cart);
      setLastTotalCents(subtotalCents);
      setLastPayments(entries);
      setLastOrderSn(sn);
      setLastCreatedAt(when);
      setPayOpen(false);
      setReceiptOpen(true);
      toast.success(`✓ ${sn}`);
      setCart([]);
    },
    [cart, subtotalCents, locale]
  );

  // ── Global shortcuts ─────────────────────────────────────────────────────
  // Ctrl+key shortcuts without palette
  const directShortcutsRef = useRef({ openPayment, clearCart, openQr: () => setQrOpen(true) });
  directShortcutsRef.current = { openPayment, clearCart, openQr: () => setQrOpen(true) };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl+K → toggle palette
      if (meta && e.key === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      // Only fire direct shortcuts when palette is closed
      if (paletteOpen) return;

      if (meta && e.key === 'd') {
        e.preventDefault();
        directShortcutsRef.current.clearCart();
      } else if (meta && e.key === 'q') {
        e.preventDefault();
        directShortcutsRef.current.openQr();
      } else if (e.key === 'Enter' && !e.shiftKey && !meta) {
        // Enter to pay — only when focus is not in an input/textarea
        const tag = (document.activeElement as HTMLElement)?.tagName;
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
          directShortcutsRef.current.openPayment();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [paletteOpen]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950">

      {/* ── Top bar ───────────────────────────────────────────────── */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {msg.title}
          </h1>
          {/* Doc kind badge */}
          <button
            type="button"
            onClick={() =>
              setDocKind(
                (k) =>
                  DOC_KIND_CYCLE[(DOC_KIND_CYCLE.indexOf(k) + 1) % DOC_KIND_CYCLE.length] ?? k
              )
            }
            className="flex h-6 items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 text-xs font-medium text-neutral-600 transition-colors hover:border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700"
            title="Click to cycle doc type"
          >
            {msg.docType[docKind]}
            <ChevronDown className="size-3" aria-hidden />
          </button>
        </div>

        {/* Cmd+K trigger — center */}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className={cn(
            'hidden sm:flex items-center gap-2 rounded-lg border px-4 py-1.5 text-sm',
            'border-neutral-200 bg-neutral-50 text-neutral-500 transition-all',
            'hover:border-neutral-300 hover:bg-white hover:text-neutral-700',
            'dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400',
            'dark:hover:border-neutral-600 dark:hover:bg-neutral-800 dark:hover:text-neutral-200',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400',
            'w-60 justify-between'
          )}
        >
          <span className="flex items-center gap-2">
            <Command className="size-3.5" aria-hidden />
            <span>{msg.subtitle}</span>
          </span>
          <ShortcutBadge keys={['⌘', 'K']} />
        </button>

        {/* Right side actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700"
          >
            <QrCode className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">{msg.clockQr}</span>
            <ShortcutBadge keys={['⌘', 'Q']} />
          </button>
        </div>
      </header>

      {/* ── Main split ────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">

        {/* LEFT — Cart (primary view for keyboard cashier) */}
        <main className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden">

          {/* Customer bar */}
          <div className="flex shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
            <User2 className="size-4 shrink-0 text-neutral-400" aria-hidden />
            {customer ? (
              <div className="flex flex-1 items-center gap-3 min-w-0">
                <span className="font-medium text-sm text-neutral-900 dark:text-neutral-100 truncate">
                  {customer.name}
                </span>
                {customer.id !== 'walkin' && (
                  <span className="text-xs tabular-nums text-neutral-500 shrink-0">
                    {msg.customer.balance} {formatCents(customer.balanceCents, locale)}
                    {customer.timesCardBalance > 0 && (
                      <> · {msg.customer.timesCard} ×{customer.timesCardBalance}</>
                    )}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCustomer(null)}
                  aria-label={msg.customer.clear}
                  className="ml-auto shrink-0 rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex-1 text-left text-sm text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
              >
                {locale === 'zh-CN' ? '搜索顾客 或 按 ⌘K …' : 'Search customer or press ⌘K…'}
              </button>
            )}
          </div>

          {/* Cart list */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <div className="flex size-16 items-center justify-center rounded-2xl border-2 border-dashed border-neutral-200 dark:border-neutral-800">
                  <ShoppingCart className="size-7 text-neutral-300 dark:text-neutral-700" />
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-500 dark:text-neutral-500">
                    {msg.cart.empty}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-600">
                    {msg.shortcutHint}
                    {' '}
                    <ShortcutInline keys={['⌘', 'K']} />
                    {' '}
                    {msg.shortcutOpen}
                  </p>
                </div>
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5" role="list">
                {cart.map((line) => (
                  <CartRow
                    key={line.lineId}
                    line={line}
                    locale={locale}
                    msg={msg}
                    onQtyChange={changeQty}
                    onRemove={removeLine}
                  />
                ))}
              </ul>
            )}
          </div>
        </main>

        {/* RIGHT — Summary + Pay rail */}
        <aside className="flex w-full shrink-0 flex-col border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:w-72 lg:border-l lg:border-t-0 xl:w-80">

          {/* Open palette shortcut panel */}
          <div className="flex-1 flex flex-col items-center justify-center gap-5 p-6">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className={cn(
                'flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center',
                'border-neutral-200 transition-all duration-150',
                'hover:border-neutral-300 hover:bg-neutral-50',
                'dark:border-neutral-800 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/50',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400',
                'w-full'
              )}
            >
              <div className="flex size-14 items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-800">
                <Command className="size-6 text-neutral-600 dark:text-neutral-400" />
              </div>
              <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                {locale === 'zh-CN' ? '命令面板' : 'Command Palette'}
              </p>
              <ShortcutBadge keys={['⌘', 'K']} large />
            </button>

            {/* Quick shortcuts grid */}
            <div className="grid w-full grid-cols-2 gap-2">
              <QuickAction
                label={locale === 'zh-CN' ? '添加服务' : 'Add Service'}
                keys={['⌘', 'K']}
                onClick={() => setPaletteOpen(true)}
              />
              <QuickAction
                label={locale === 'zh-CN' ? '收款结账' : 'Pay Now'}
                keys={['↵']}
                onClick={openPayment}
                accent
              />
              <QuickAction
                label={locale === 'zh-CN' ? '打卡 QR' : 'Clock QR'}
                keys={['⌘', 'Q']}
                onClick={() => setQrOpen(true)}
              />
              <QuickAction
                label={locale === 'zh-CN' ? '清空购物车' : 'Clear Cart'}
                keys={['⌘', 'D']}
                onClick={clearCart}
              />
            </div>
          </div>

          {/* Summary + Pay footer — always visible */}
          <div className="shrink-0 border-t border-neutral-200 p-4 dark:border-neutral-800">
            <div className="mb-3 flex items-baseline justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-600">
                {msg.summary.total}
                {itemCount > 0 && (
                  <span className="ml-1.5 font-normal normal-case">
                    ({itemCount} {msg.summary.items})
                  </span>
                )}
              </span>
              <span className="font-mono text-2xl font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
                {formatCents(subtotalCents, locale)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={openPayment}
              className={cn(
                'flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold',
                'transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400',
                'active:scale-[.99]',
                cart.length > 0
                  ? 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white'
                  : 'cursor-not-allowed bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-600'
              )}
            >
              <CreditCard className="size-4" aria-hidden />
              {msg.pay.label}
              {subtotalCents > 0 && (
                <span className="ml-1 font-mono font-normal opacity-75">
                  · {formatCents(subtotalCents, locale)}
                </span>
              )}
              <ShortcutBadge keys={['↵']} inverted={cart.length > 0} />
            </button>
          </div>
        </aside>
      </div>

      {/* ── Command Palette Dialog ──────────────────────────────── */}
      <CmdPaletteDialog
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        locale={locale}
        msg={msg}
        cart={cart}
        customer={customer}
        docKind={docKind}
        onAddService={addService}
        onSelectCustomer={setCustomer}
        onSetDocKind={setDocKind}
        onPay={openPayment}
        onClearCart={clearCart}
        onClockQr={() => setQrOpen(true)}
        onReceipt={() => setReceiptOpen(true)}
      />

      {/* Dialogs */}
      <PaymentDialog
        locale={locale}
        open={payOpen}
        onOpenChange={setPayOpen}
        grandTotalCents={subtotalCents}
        memberBalanceCents={customer?.balanceCents ?? 0}
        timesCardBalance={customer?.timesCardBalance ?? 0}
        onConfirm={confirmPayment}
      />

      <ReceiptPreview
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        locale={locale}
        orderSn={lastOrderSn}
        storeName="Dan Hana · Chinatown"
        createdAt={lastCreatedAt}
        customer={customer}
        cart={lastCartSnapshot}
        payments={lastPayments}
        grandTotalCents={lastTotalCents}
      />

      <ClockQrDialog open={qrOpen} onOpenChange={setQrOpen} />
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

function CartRow({
  line,
  locale,
  msg,
  onQtyChange,
  onRemove,
}: {
  line: CartLineItem;
  locale: CmdPaletteLocale;
  msg: ReturnType<typeof getMsg>;
  onQtyChange: (lineId: string, delta: number) => void;
  onRemove: (lineId: string) => void;
}) {
  return (
    <li className="group flex items-center gap-3 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
          {locale === 'zh-CN' ? line.service.name : line.service.nameEn}
        </span>
        <span className="block text-xs tabular-nums text-neutral-500">
          {formatCents(line.service.priceCents, locale)}
        </span>
      </span>

      {/* Qty controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onQtyChange(line.lineId, -1)}
          className="flex size-6 items-center justify-center rounded border border-neutral-200 text-neutral-500 transition-colors hover:border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
          aria-label="decrease"
        >
          <Minus className="size-3" />
        </button>
        <span className="w-6 text-center text-sm tabular-nums font-medium text-neutral-900 dark:text-neutral-100">
          {line.quantity}
        </span>
        <button
          type="button"
          onClick={() => onQtyChange(line.lineId, 1)}
          className="flex size-6 items-center justify-center rounded border border-neutral-200 text-neutral-500 transition-colors hover:border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
          aria-label="increase"
        >
          <Plus className="size-3" />
        </button>
      </div>

      {/* Line total */}
      <span className="w-16 text-right font-mono text-sm tabular-nums font-semibold text-neutral-900 dark:text-neutral-100">
        {formatCents(line.service.priceCents * line.quantity, locale)}
      </span>

      {/* Remove */}
      <button
        type="button"
        onClick={() => onRemove(line.lineId)}
        aria-label={msg.cart.remove}
        className="flex size-6 items-center justify-center rounded text-neutral-300 opacity-0 transition-all group-hover:opacity-100 hover:bg-neutral-100 hover:text-neutral-600 dark:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-400"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

function ShortcutBadge({
  keys,
  large,
  inverted,
}: {
  keys: string[];
  large?: boolean;
  inverted?: boolean;
}) {
  return (
    <span className="flex items-center gap-0.5">
      {keys.map((k, i) => (
        <kbd
          key={i}
          className={cn(
            'inline-flex items-center justify-center rounded font-mono font-semibold leading-none',
            large ? 'px-2 py-1 text-sm' : 'px-1.5 py-0.5 text-[10px]',
            inverted
              ? 'bg-white/20 text-white dark:bg-neutral-900/20 dark:text-neutral-900'
              : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
          )}
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}

function ShortcutInline({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {keys.map((k, i) => (
        <kbd
          key={i}
          className="inline-flex items-center justify-center rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}

function QuickAction({
  label,
  keys,
  onClick,
  accent,
}: {
  label: string;
  keys: string[];
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400',
        accent
          ? 'border-neutral-900 bg-neutral-900 hover:bg-neutral-800 dark:border-neutral-100 dark:bg-neutral-100 dark:hover:bg-white'
          : 'border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700'
      )}
    >
      <span
        className={cn(
          'text-xs font-medium',
          accent ? 'text-white dark:text-neutral-900' : 'text-neutral-700 dark:text-neutral-300'
        )}
      >
        {label}
      </span>
      <span className="flex gap-0.5">
        {keys.map((k, i) => (
          <kbd
            key={i}
            className={cn(
              'inline-flex items-center justify-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
              accent
                ? 'bg-white/20 text-white dark:bg-neutral-900/20 dark:text-neutral-900'
                : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-500'
            )}
          >
            {k}
          </kbd>
        ))}
      </span>
    </button>
  );
}

// ── helpers ────────────────────────────────────────────────────────────────

function generateOrderSn(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
  return `Z${yyyy}${mm}${dd}${seq}`;
}

function formatOrderStamp(locale: CmdPaletteLocale): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Singapore',
  }).format(new Date());
}
