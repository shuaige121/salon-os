'use client';

import { useMemo, useState } from 'react';
import { QrCode, Receipt, ShoppingCart, CreditCard, FilePlus2, Package } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import { ClockQrDialog } from '@/components/cashier/clock-qr-dialog';
import { CustomerSearchPanel } from '@/components/cashier/customer-search';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import type { CartLineItem, DocumentKind, PaymentEntry } from '@/lib/cashier/types';
import type { MockCustomer, MockEmployee, MockServiceItem } from '@/lib/mocks/cashier';
import { IpadServiceGrid } from './_ipad-service-grid';
import { IpadCartPanel } from './_ipad-cart-panel';
import { getMsg, type IpadPosLocale } from './_messages';

/** Square-POS-style doc kind buttons with icons */
const DOC_KINDS: { value: DocumentKind; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
  { value: 'consume',         icon: ShoppingCart, color: 'text-violet-600 dark:text-violet-400' },
  { value: 'topup',           icon: CreditCard,   color: 'text-emerald-600 dark:text-emerald-400' },
  { value: 'open_card',       icon: FilePlus2,    color: 'text-sky-600 dark:text-sky-400' },
  { value: 'times_card_sale', icon: Package,      color: 'text-amber-600 dark:text-amber-400' },
];

interface Props {
  locale: IpadPosLocale;
}

export function IpadPosWorkspace({ locale }: Props) {
  const msg = getMsg(locale);

  const [customer, setCustomer] = useState<MockCustomer | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [docKind, setDocKind] = useState<DocumentKind>('consume');
  const [payOpen, setPayOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lastPayments, setLastPayments] = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn] = useState('');
  const [lastCreatedAt, setLastCreatedAt] = useState('');
  const [lastCartSnapshot, setLastCartSnapshot] = useState<CartLineItem[]>([]);
  const [lastTotalCents, setLastTotalCents] = useState(0);

  const subtotalCents = useMemo(
    () => cart.reduce((sum, l) => sum + l.service.priceCents * l.quantity, 0),
    [cart]
  );

  const addService = (service: MockServiceItem) => {
    setCart((curr) => {
      const existing = curr.find((l) => l.service.id === service.id);
      if (existing) {
        return curr.map((l) =>
          l.lineId === existing.lineId ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      const lineId = `ipad_${Date.now().toString(36)}_${curr.length}`;
      return [...curr, { lineId, service, quantity: 1, servingEmployees: [] }];
    });
  };

  const setLineQuantity = (lineId: string, qty: number) =>
    setCart((curr) => curr.map((l) => (l.lineId === lineId ? { ...l, quantity: qty } : l)));

  const removeLine = (lineId: string) =>
    setCart((curr) => curr.filter((l) => l.lineId !== lineId));

  const setLineEmployees = (lineId: string, employees: MockEmployee[]) =>
    setCart((curr) =>
      curr.map((l) => (l.lineId === lineId ? { ...l, servingEmployees: employees } : l))
    );

  const openPayment = () => {
    if (cart.length === 0) {
      toast.error(msg.pay.empty);
      return;
    }
    setPayOpen(true);
  };

  const confirmPayment = (entries: PaymentEntry[]) => {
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
  };

  const itemCount = cart.reduce((n, l) => n + l.quantity, 0);

  return (
    /*
     * Layout — iPad 1024×768 landscape:
     *   [ service grid 62% ] [ cart + customer + pay 38% ]
     *
     * Mobile: stacks vertically — services → cart → pay bar.
     */
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-0 overflow-hidden">
      {/* ── Top header bar ─────────────────────────────────────── */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 dark:bg-card">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold tracking-tight text-foreground">{msg.title}</h1>
          {/* Doc kind selector — compact tab row */}
          <div className="hidden gap-1 sm:flex" role="tablist">
            {DOC_KINDS.map(({ value, icon: Icon, color }) => {
              const label = msg.docType[value];
              const active = docKind === value;
              return (
                <button
                  key={value}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setDocKind(value)}
                  className={cn(
                    'flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? `bg-accent ${color} shadow-sm`
                      : 'text-muted-foreground hover:bg-accent/70'
                  )}
                >
                  <Icon className={cn('size-3.5', active && color)} aria-hidden />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clock QR shortcut */}
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elev px-3 text-sm font-medium text-foreground-soft transition-colors hover:bg-accent"
        >
          <QrCode className="size-4" aria-hidden />
          <span className="hidden sm:inline">{msg.clockQr}</span>
        </button>
      </header>

      {/* ── Main workspace ─────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">

        {/* LEFT — Service grid */}
        <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3 lg:p-4">
          <IpadServiceGrid locale={locale} msg={msg} onAdd={addService} />
        </section>

        {/* RIGHT — Cart + Customer + Pay */}
        <aside className="flex w-full shrink-0 flex-col border-t border-border bg-surface/50 lg:w-[360px] lg:border-l lg:border-t-0 dark:bg-surface/20 xl:w-[400px]">

          {/* Customer search — compact at top of right rail */}
          <div className="shrink-0 border-b border-border p-3">
            <CustomerSearchPanel
              locale={locale}
              customer={customer}
              onChange={setCustomer}
            />
          </div>

          {/* Cart list */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {msg.cart.title}
                {itemCount > 0 && (
                  <span className="ml-1.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {itemCount}
                  </span>
                )}
              </h2>
            </div>
            <IpadCartPanel
              locale={locale}
              msg={msg}
              lines={cart}
              onQuantityChange={setLineQuantity}
              onRemove={removeLine}
              onEmployeesChange={setLineEmployees}
            />
          </div>

          {/* ── Bottom action bar — always visible ─────────────── */}
          <div className="shrink-0 border-t border-border bg-card p-3 dark:bg-card">
            {/* Total row */}
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-muted-foreground">
                {msg.summary.total}
                {itemCount > 0 && (
                  <span className="ml-1 text-xs text-muted-foreground/60">
                    ({itemCount} {msg.summary.items})
                  </span>
                )}
              </span>
              <span className="font-mono text-2xl font-extrabold tabular-nums text-foreground">
                {formatCents(subtotalCents, locale)}
              </span>
            </div>

            {/* PAY button — 64px tall, full-width, green when active */}
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={openPayment}
              className={cn(
                'flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-lg font-extrabold tracking-wide shadow-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[.98]',
                cart.length > 0
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-700'
                  : 'cursor-not-allowed bg-muted text-muted-foreground'
              )}
            >
              <Receipt className="size-5" aria-hidden />
              {msg.pay.label}
              {subtotalCents > 0 && (
                <span className="ml-1 font-mono text-base opacity-90">
                  · {formatCents(subtotalCents, locale)}
                </span>
              )}
            </button>
          </div>
        </aside>
      </div>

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

// ── helpers ────────────────────────────────────────────────────────────────

function generateOrderSn(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
  return `Z${yyyy}${mm}${dd}${seq}`;
}

function formatOrderStamp(locale: IpadPosLocale): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Singapore',
  }).format(new Date());
}
