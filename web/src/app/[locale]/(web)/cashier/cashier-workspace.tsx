'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { QrCode, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CartList } from '@/components/cashier/cart';
import { ClockQrDialog } from '@/components/cashier/clock-qr-dialog';
import { CustomerSearchPanel } from '@/components/cashier/customer-search';
import { DocTypeTabs } from '@/components/cashier/doc-type-tabs';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { isLiveMode, apiFetch } from '@/lib/api';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import { ServicePicker } from '@/components/cashier/service-picker';
import { SummaryRail } from '@/components/cashier/summary-rail';
import { formatCents } from '@/lib/money';
import type {
  CartLineItem,
  DocumentKind,
  PaymentEntry
} from '@/lib/cashier/types';
import type {
  MockCustomer,
  MockEmployee,
  MockServiceItem
} from '@/lib/mocks/cashier';

/**
 * Full POS workspace.
 *
 * Layout (desktop):
 *   ┌──────────────────────────────────────────┬───────────────────┐
 *   │ DocTypeTabs + ServicePicker + CartList   │ CustomerSearch    │
 *   │   (70% · left · overflow-y-auto)         │ SummaryRail       │
 *   │                                          │ PayButton         │
 *   │                                          │ ClockQRButton     │
 *   └──────────────────────────────────────────┴───────────────────┘
 *
 * iPhone SE 375×667: columns stack; left column keeps `overflow-x-auto` so
 * the busy cart line never clips awkwardly.
 */
export function CashierWorkspace({
  locale,
  title,
  subtitle
}: {
  locale: 'zh-CN' | 'en';
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('cashier');
  const [customer, setCustomer] = useState<MockCustomer | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [docKind, setDocKind] = useState<DocumentKind>('consume');
  const [payOpen, setPayOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lastPayments, setLastPayments] = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn] = useState<string>('');
  const [lastCreatedAt, setLastCreatedAt] = useState<string>('');
  const [lastCartSnapshot, setLastCartSnapshot] = useState<CartLineItem[]>([]);
  const [lastTotalCents, setLastTotalCents] = useState<number>(0);

  const subtotalCents = useMemo(
    () =>
      cart.reduce(
        (sum, line) => sum + line.service.priceCents * line.quantity,
        0
      ),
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
      const lineId = `line_${Date.now().toString(36)}_${curr.length}`;
      return [...curr, { lineId, service, quantity: 1, servingEmployees: [] }];
    });
  };

  const setLineQuantity = (lineId: string, quantity: number) => {
    setCart((curr) =>
      curr.map((l) => (l.lineId === lineId ? { ...l, quantity } : l))
    );
  };

  const removeLine = (lineId: string) =>
    setCart((curr) => curr.filter((l) => l.lineId !== lineId));

  const setLineEmployees = (lineId: string, employees: MockEmployee[]) =>
    setCart((curr) =>
      curr.map((l) => (l.lineId === lineId ? { ...l, servingEmployees: employees } : l))
    );

  const openPayment = () => {
    if (cart.length === 0) {
      toast.error(t('toast.cartEmpty'));
      return;
    }
    setPayOpen(true);
  };

  const confirmPayment = async (entries: PaymentEntry[]) => {
    const sn = generateOrderSn();
    const when = formatOrderStamp(locale);
    // Snapshot cart + total BEFORE clearing so the receipt preview renders
    // the right state after the cart is reset for the next customer.
    setLastCartSnapshot(cart);
    setLastTotalCents(subtotalCents);
    setLastPayments(entries);
    setLastCreatedAt(when);
    setPayOpen(false);

    let receiptSn = sn;
    if (isLiveMode()) {
      // Persist a REAL order; card_balance payments deduct the member's stored
      // value server-side in a transaction.
      try {
        const res = await apiFetch<{ id: string; memberBalanceCents: number | null }>('/orders', {
          method: 'POST',
          body: JSON.stringify({
            memberId: customer?.id ?? null,
            storeId:
              customer?.storeId ??
              cart.find((l) => l.servingEmployees[0]?.storeId)?.servingEmployees[0]?.storeId ??
              null,
            employeeId: cart.find((l) => l.servingEmployees.length > 0)?.servingEmployees[0]?.id ?? null,
            items: cart.map((l) => ({
              name: l.service.name,
              qty: l.quantity,
              unitPriceCents: l.service.priceCents
            })),
            payments: entries.map((e) => ({ method: e.method, amountCents: e.amountCents })),
            totalCents: subtotalCents
          })
        });
        receiptSn = res.id;
        if (res.memberBalanceCents != null && customer) {
          setCustomer({ ...customer, balanceCents: res.memberBalanceCents });
        }
      } catch (err) {
        const msg = (err as Error).message;
        toast.error(
          msg === 'INSUFFICIENT_BALANCE'
            ? locale === 'en'
              ? 'Insufficient card balance'
              : '卡金余额不足'
            : locale === 'en'
              ? 'Checkout failed'
              : '结账失败'
        );
        return; // keep cart so the cashier can retry
      }
    }

    setLastOrderSn(receiptSn);
    setReceiptOpen(true);
    toast.success(t('toast.paid', { sn: receiptSn }));
    // Reset cart (customer retained for convenience on repeat purchases)
    setCart([]);
  };

  const payButtonEnabled = cart.length > 0;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col gap-4 px-4 py-6 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-3xl italic text-foreground lg:text-4xl">
            {title}
          </h1>
          <p className="text-sm text-foreground-soft">{subtitle}</p>
        </div>
        <Button
          variant="outline"
          onClick={() => setQrOpen(true)}
          className="gap-2"
        >
          <QrCode className="size-4" aria-hidden />
          {t('clockQr.button')}
        </Button>
      </header>

      <div className="grid flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Left column · workspace (70%) */}
        <section className="flex min-w-0 flex-col gap-4 overflow-x-auto">
          <DocTypeTabs value={docKind} onChange={setDocKind} />

          <ServicePicker locale={locale} onAdd={addService} />

          <CartList
            locale={locale}
            lines={cart}
            onQuantityChange={setLineQuantity}
            onRemove={removeLine}
            onEmployeesChange={setLineEmployees}
          />
        </section>

        {/* Right rail · customer + pay (30%) */}
        <aside className="flex flex-col gap-4 xl:sticky xl:top-20 xl:h-fit">
          <CustomerSearchPanel
            locale={locale}
            customer={customer}
            onChange={setCustomer}
          />

          <SummaryRail locale={locale} subtotalCents={subtotalCents} />

          <Button
            size="lg"
            className="h-12 gap-2 text-base"
            disabled={!payButtonEnabled}
            onClick={openPayment}
          >
            <Receipt className="size-4" />
            {t('payNow', { amount: formatCents(subtotalCents, locale) })}
          </Button>

          <p className="text-xs text-muted-foreground">
            {t('docKindHint', {
              kind: t(`docType.${docKind}` as Parameters<typeof t>[0])
            })}
          </p>
        </aside>
      </div>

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
  // Z + YYYYMMDD + 4-digit · MRRJ-REFERENCE §2.4 orderSn convention
  return `Z${yyyy}${mm}${dd}${seq}`;
}

function formatOrderStamp(locale: 'zh-CN' | 'en'): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Singapore'
  }).format(new Date());
}

