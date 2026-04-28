'use client';

/**
 * WalletWorkspace — Apple Wallet 风移动收银
 *
 * 设计哲学：
 * - 单手拇指操作、底部抽屉式输入
 * - 卡片堆叠（顾客卡 → 服务卡 → 合计卡）
 * - 毛玻璃背景、深色为主、iOS 圆角
 * - iPhone 14 Pro 393×852 主战场；桌面居中 max-w-sm 卡片栏
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { X, Plus, ChevronDown, Search, User, Tag } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCents, gstFromGrossCents, netFromGrossCents } from '@/lib/money';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import { EmployeePickerDialog } from '@/components/cashier/employee-picker';
import {
  searchCustomers,
  MOCK_SERVICES,
  MOCK_EMPLOYEES,
  type MockCustomer,
  type MockServiceItem,
  type MockEmployee,
} from '@/lib/mocks/cashier';
import type { CartLineItem, DocumentKind, PaymentEntry } from '@/lib/cashier/types';
import { msg, type WalletLocale, type MsgKey } from './_messages';

// ── Constants ─────────────────────────────────────────────────────────────────

const DOC_KINDS: { kind: DocumentKind; key: MsgKey }[] = [
  { kind: 'consume',         key: 'docConsume' },
  { kind: 'topup',           key: 'docTopup' },
  { kind: 'open_card',       key: 'docOpenCard' },
  { kind: 'times_card_sale', key: 'docTimesCard' },
];

const SVC_CATS: Array<{ cat: MockServiceItem['category'] | 'all'; key: MsgKey }> = [
  { cat: 'all',     key: 'svcAll' },
  { cat: 'haircut', key: 'svcHaircut' },
  { cat: 'color',   key: 'svcColor' },
  { cat: 'perm',    key: 'svcPerm' },
  { cat: 'spa',     key: 'svcSpa' },
  { cat: 'nail',    key: 'svcNail' },
  { cat: 'other',   key: 'svcOther' },
];

// ── Types ─────────────────────────────────────────────────────────────────────

type Sheet = 'none' | 'customer' | 'service' | 'payment';

// ── Component ─────────────────────────────────────────────────────────────────

interface WalletWorkspaceProps {
  locale: WalletLocale;
}

export function WalletWorkspace({ locale }: WalletWorkspaceProps) {
  const t = useCallback((key: MsgKey) => msg(locale, key), [locale]);

  // Core state
  const [docKind, setDocKind]       = useState<DocumentKind>('consume');
  const [customer, setCustomer]     = useState<MockCustomer | null>(null);
  const [cart, setCart]             = useState<CartLineItem[]>([]);

  // Sheet state
  const [sheet, setSheet]           = useState<Sheet>('none');

  // Customer search
  const [custQuery, setCustQuery]   = useState('');
  const [custResults, setCustResults] = useState<MockCustomer[]>([]);
  const custInputRef                = useRef<HTMLInputElement>(null);

  // Service picker
  const [svcQuery, setSvcQuery]     = useState('');
  const [svcCat, setSvcCat]         = useState<MockServiceItem['category'] | 'all'>('all');

  // Employee picker
  const [editingLine, setEditingLine] = useState<string | null>(null);

  // Receipt
  const [receiptOpen, setReceiptOpen]         = useState(false);
  const [lastPayments, setLastPayments]         = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn]           = useState('');
  const [lastCreatedAt, setLastCreatedAt]       = useState('');
  const [lastCartSnapshot, setLastCartSnapshot] = useState<CartLineItem[]>([]);
  const [lastTotalCents, setLastTotalCents]     = useState(0);

  // Computed
  const subtotalCents = useMemo(
    () => cart.reduce((sum, l) => sum + l.service.priceCents * l.quantity, 0),
    [cart],
  );
  const gstCents = gstFromGrossCents(subtotalCents);
  const netCents = netFromGrossCents(subtotalCents);

  const filteredSvc = useMemo(() => {
    return MOCK_SERVICES.filter((s) => {
      if (svcCat !== 'all' && s.category !== svcCat) return false;
      const q = svcQuery.trim().toLowerCase();
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.nameEn.toLowerCase().includes(q);
    });
  }, [svcCat, svcQuery]);

  // Customer search debounce
  useEffect(() => {
    if (!custQuery.trim()) { setCustResults([]); return; }
    const id = setTimeout(() => setCustResults(searchCustomers(custQuery)), 250);
    return () => clearTimeout(id);
  }, [custQuery]);

  // Focus input when customer sheet opens
  useEffect(() => {
    if (sheet === 'customer') {
      const id = setTimeout(() => custInputRef.current?.focus(), 80);
      return () => clearTimeout(id);
    }
  }, [sheet]);

  // Cart ops
  const addService = (svc: MockServiceItem) => {
    setCart((curr) => {
      const ex = curr.find((l) => l.service.id === svc.id);
      if (ex) return curr.map((l) => l.lineId === ex.lineId ? { ...l, quantity: l.quantity + 1 } : l);
      const lineId = `line_${Date.now().toString(36)}_${curr.length}`;
      return [...curr, { lineId, service: svc, quantity: 1, servingEmployees: [] }];
    });
    toast.success(`${locale === 'zh-CN' ? svc.name : svc.nameEn} ${t('cartUpdated')}`);
  };

  const setLineQty = (lineId: string, qty: number) => {
    if (qty < 1) return removeLine(lineId);
    setCart((curr) => curr.map((l) => l.lineId === lineId ? { ...l, quantity: qty } : l));
  };

  const removeLine = (lineId: string) => setCart((curr) => curr.filter((l) => l.lineId !== lineId));

  const setLineEmployees = (lineId: string, emps: MockEmployee[]) =>
    setCart((curr) => curr.map((l) => l.lineId === lineId ? { ...l, servingEmployees: emps } : l));

  const clearCart = () => { setCart([]); setCustomer(null); setCustQuery(''); };

  const confirmPayment = (entries: PaymentEntry[]) => {
    const sn = generateOrderSn();
    const when = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
      dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Singapore',
    }).format(new Date());
    setLastCartSnapshot(cart);
    setLastTotalCents(subtotalCents);
    setLastPayments(entries);
    setLastOrderSn(sn);
    setLastCreatedAt(when);
    setSheet('none');
    setReceiptOpen(true);
    setCart([]);
    toast.success(`${t('paymentDone')} ${sn}`);
  };

  // Close sheet on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheet('none');
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="relative flex h-[100dvh] flex-col bg-black/90 antialiased dark:bg-black/95">

      {/* ── Frosted background gradient ──────────────────────────────────── */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-indigo-950/60 via-purple-950/30 to-black/80"
      />

      {/* ── Desktop centering wrapper ─────────────────────────────────────
          On screens > sm, we center a max-w-sm column to simulate a phone. */}
      <div className="relative z-10 mx-auto flex h-full w-full max-w-sm flex-col">

        {/* ── Status bar row ──────────────────────────────────────────────── */}
        <div className="flex shrink-0 items-center justify-between px-5 pb-1 pt-3 text-[11px] font-medium text-white/50">
          <span className="tracking-wider">{t('storeName')}</span>
          <span>{t('storeAddress')}</span>
        </div>

        {/* ── Doc type pill row ────────────────────────────────────────────── */}
        <div className="flex shrink-0 gap-2 overflow-x-auto px-5 pb-3 pt-1 scrollbar-none">
          {DOC_KINDS.map(({ kind, key }) => (
            <button
              key={kind}
              type="button"
              onClick={() => setDocKind(kind)}
              className={cn(
                'shrink-0 rounded-full px-4 py-1 text-xs font-semibold transition-all',
                docKind === kind
                  ? 'bg-white text-black shadow-lg shadow-white/20'
                  : 'bg-white/10 text-white/60 backdrop-blur-sm hover:bg-white/20',
              )}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {/* ── Card stack — scrollable ──────────────────────────────────────── */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-32 pt-1 scrollbar-none">

          {/* Card 1: Customer ────────────────────────────────────────────── */}
          <WalletCard>
            <button
              type="button"
              className="flex w-full items-center justify-between"
              onClick={() => setSheet(sheet === 'customer' ? 'none' : 'customer')}
            >
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-white/10">
                  <User className="size-5 text-white/70" />
                </div>
                <div className="text-left">
                  <p className="font-semibold text-white">
                    {customer ? customer.name : t('walkin')}
                  </p>
                  <p className="text-xs text-white/50">
                    {customer
                      ? (customer.id === 'walkin' ? t('walkinSub') : customer.mobile)
                      : t('tapToSearch')}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={cn(
                  'size-4 text-white/40 transition-transform',
                  sheet === 'customer' && 'rotate-180',
                )}
              />
            </button>

            {/* Customer detail when selected */}
            {customer && customer.id !== 'walkin' && (
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                <InfoChip label={t('balance')} value={formatCents(customer.balanceCents, locale)} />
                <InfoChip label={t('timesLeft')} value={`${customer.timesCardBalance}`} />
                <InfoChip label={t('lastVisit')} value={customer.lastVisit || '—'} />
              </div>
            )}

            {/* Tags */}
            {customer && customer.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {customer.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-medium text-violet-300"
                  >
                    <Tag className="size-2.5" />
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </WalletCard>

          {/* Card 2: Order Lines ─────────────────────────────────────────── */}
          <WalletCard>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-widest text-white/50">
                {cart.length > 0 ? `${cart.length} ${locale === 'zh-CN' ? '项' : 'item(s)'}` : locale === 'zh-CN' ? '购物清单' : 'Order'}
              </p>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs text-red-400/70 hover:text-red-400"
                >
                  {t('cartClear')}
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <p className="py-4 text-center text-sm text-white/30">{t('cartEmpty')}</p>
            ) : (
              <ul className="space-y-2">
                {cart.map((line) => {
                  const lineName = locale === 'en' ? line.service.nameEn : line.service.name;
                  const lineCents = line.service.priceCents * line.quantity;
                  return (
                    <li key={line.lineId} className="flex items-center gap-2">
                      {/* Qty stepper */}
                      <div className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-1.5 py-0.5">
                        <button
                          type="button"
                          aria-label="decrease"
                          onClick={() => setLineQty(line.lineId, line.quantity - 1)}
                          className="flex size-5 items-center justify-center rounded-full text-white/60 hover:text-white"
                        >
                          <span className="text-sm leading-none">−</span>
                        </button>
                        <span className="min-w-[1.2rem] text-center text-xs tabular-nums text-white">{line.quantity}</span>
                        <button
                          type="button"
                          aria-label="increase"
                          onClick={() => setLineQty(line.lineId, line.quantity + 1)}
                          className="flex size-5 items-center justify-center rounded-full text-white/60 hover:text-white"
                        >
                          <span className="text-sm leading-none">+</span>
                        </button>
                      </div>

                      {/* Name + staff */}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{lineName}</p>
                        <button
                          type="button"
                          onClick={() => setEditingLine(line.lineId)}
                          className="truncate text-[11px] text-white/40 hover:text-violet-400"
                        >
                          {line.servingEmployees.length > 0
                            ? line.servingEmployees.map((e) => e.name).join(' · ')
                            : t('assignStaff')}
                        </button>
                      </div>

                      {/* Amount + remove */}
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular-nums text-sm font-semibold text-white/80">
                          {formatCents(lineCents, locale)}
                        </span>
                        <button
                          type="button"
                          aria-label={t('removeItem')}
                          onClick={() => removeLine(line.lineId)}
                          className="flex size-5 items-center justify-center rounded-full bg-white/10 text-white/40 hover:bg-red-500/20 hover:text-red-400"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Add service button */}
            <button
              type="button"
              onClick={() => setSheet('service')}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 py-2.5 text-sm text-white/50 transition-colors hover:border-white/40 hover:text-white/80"
            >
              <Plus className="size-4" />
              {t('addService')}
            </button>
          </WalletCard>

          {/* Card 3: Totals ──────────────────────────────────────────────── */}
          {cart.length > 0 && (
            <WalletCard>
              <div className="space-y-2">
                <TotalRow label={t('subtotal')} value={formatCents(netCents, locale)} />
                <TotalRow
                  label={`${t('gst')} (9/109)`}
                  value={formatCents(gstCents, locale)}
                  dimLabel
                />
                <div className="my-1 border-t border-white/10" />
                <TotalRow
                  label={t('grandTotal')}
                  value={formatCents(subtotalCents, locale)}
                  bold
                  accent
                />
              </div>
            </WalletCard>
          )}
        </div>

        {/* ── Sticky pay button ────────────────────────────────────────────── */}
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 mx-auto w-full max-w-sm">
          <div className="pointer-events-auto bg-gradient-to-t from-black/95 via-black/80 to-transparent px-4 pb-8 pt-6">
            <button
              type="button"
              onClick={() => {
                if (cart.length === 0) {
                  toast.error(locale === 'zh-CN' ? '请先添加服务项目' : 'Add services first');
                  return;
                }
                setSheet('payment');
              }}
              disabled={cart.length === 0}
              className={cn(
                'relative w-full overflow-hidden rounded-2xl py-4 text-base font-bold tracking-wide transition-all',
                cart.length > 0
                  ? [
                      'bg-gradient-to-r from-violet-600 to-indigo-600 text-white',
                      'shadow-lg shadow-violet-600/40',
                      'active:scale-[0.98]',
                    ]
                  : 'bg-white/10 text-white/30',
              )}
            >
              {cart.length > 0 ? (
                <span className="flex items-center justify-center gap-2">
                  {t('pay')}
                  <span className="tabular-nums opacity-90">
                    {formatCents(subtotalCents, locale)}
                  </span>
                </span>
              ) : (
                t('payDisabled')
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── Bottom Sheet: Customer ───────────────────────────────────────────── */}
      <BottomSheet open={sheet === 'customer'} onClose={() => setSheet('none')}>
        <SheetHandle />
        <div className="px-4 pb-6 pt-2">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
            <input
              ref={custInputRef}
              type="text"
              value={custQuery}
              onChange={(e) => setCustQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full rounded-2xl bg-white/10 py-3 pl-10 pr-4 text-sm text-white placeholder-white/30 outline-none focus:bg-white/15 focus:ring-1 focus:ring-violet-500/50"
            />
          </div>

          {/* Walk-in option */}
          <button
            type="button"
            className="mb-2 flex w-full items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 hover:bg-white/10"
            onClick={() => {
              setCustomer({ id: 'walkin', name: locale === 'zh-CN' ? '散客' : 'Walk-in', mobile: '', balanceCents: 0, timesCardBalance: 0, lastVisit: '', tags: ['newbie'] });
              setCustQuery('');
              setSheet('none');
            }}
          >
            <div className="flex size-9 items-center justify-center rounded-full bg-white/10">
              <User className="size-4 text-white/60" />
            </div>
            <div className="text-left">
              <p className="font-medium text-white">{t('walkin')}</p>
              <p className="text-xs text-white/40">{t('walkinSub')}</p>
            </div>
          </button>

          {/* Search results */}
          {custQuery.trim() && (
            <ul className="max-h-60 space-y-1 overflow-y-auto">
              {custResults.length === 0 ? (
                <li className="py-4 text-center text-sm text-white/40">{t('searchEmpty')}</li>
              ) : (
                custResults.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-2xl px-4 py-3 hover:bg-white/10"
                      onClick={() => {
                        setCustomer(c);
                        setCustQuery('');
                        setSheet('none');
                      }}
                    >
                      <div className="min-w-0 text-left">
                        <p className="truncate font-medium text-white">{c.name}</p>
                        <p className="truncate text-xs text-white/40">{c.mobile}</p>
                      </div>
                      <span className="shrink-0 tabular-nums text-sm text-violet-300">
                        {formatCents(c.balanceCents, locale)}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}

          {/* Current customer clear */}
          {customer && !custQuery.trim() && (
            <button
              type="button"
              className="mt-2 w-full rounded-2xl bg-red-500/10 py-3 text-sm font-medium text-red-400 hover:bg-red-500/20"
              onClick={() => { setCustomer(null); setCustQuery(''); setSheet('none'); }}
            >
              {locale === 'zh-CN' ? '清除当前客户' : 'Clear customer'}
            </button>
          )}
        </div>
      </BottomSheet>

      {/* ── Bottom Sheet: Service Picker ─────────────────────────────────────── */}
      <BottomSheet open={sheet === 'service'} onClose={() => setSheet('none')} tall>
        <SheetHandle />
        <div className="flex flex-col overflow-hidden px-4 pb-safe">
          <div className="relative mb-3 pt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" style={{ top: 'calc(50% + 4px)' }} />
            <input
              type="text"
              value={svcQuery}
              onChange={(e) => setSvcQuery(e.target.value)}
              placeholder={t('svcSearch')}
              className="w-full rounded-2xl bg-white/10 py-3 pl-10 pr-4 text-sm text-white placeholder-white/30 outline-none focus:bg-white/15 focus:ring-1 focus:ring-violet-500/50"
            />
          </div>

          {/* Category pills */}
          <div className="mb-3 flex gap-2 overflow-x-auto scrollbar-none">
            {SVC_CATS.map(({ cat, key }) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSvcCat(cat)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-all',
                  svcCat === cat
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/10 text-white/50 hover:bg-white/20',
                )}
              >
                {t(key)}
              </button>
            ))}
          </div>

          {/* Service list */}
          <ul className="flex-1 overflow-y-auto space-y-1 pb-4">
            {filteredSvc.map((svc) => (
              <li key={svc.id}>
                <button
                  type="button"
                  onClick={() => addService(svc)}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition-colors hover:bg-white/10 active:bg-white/20"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">
                      {locale === 'en' ? svc.nameEn : svc.name}
                    </p>
                    <p className="text-xs text-white/40">
                      {locale === 'en' ? svc.name : svc.nameEn} · {svc.durationMin} min
                    </p>
                  </div>
                  <div className="ml-3 flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-sm font-semibold text-violet-300">
                      {formatCents(svc.priceCents, locale)}
                    </span>
                    <div className="flex size-7 items-center justify-center rounded-full bg-violet-600/30 text-violet-400">
                      <Plus className="size-3.5" />
                    </div>
                  </div>
                </button>
              </li>
            ))}
            {filteredSvc.length === 0 && (
              <li className="py-8 text-center text-sm text-white/30">{t('searchEmpty')}</li>
            )}
          </ul>
        </div>
      </BottomSheet>

      {/* ── Bottom sheet backdrop ────────────────────────────────────────────── */}
      {sheet !== 'none' && sheet !== 'payment' && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm"
          onClick={() => setSheet('none')}
          aria-hidden
        />
      )}

      {/* ── Dialogs ──────────────────────────────────────────────────────────── */}
      {editingLine && (
        <EmployeePickerDialog
          open
          onOpenChange={(open) => { if (!open) setEditingLine(null); }}
          employees={MOCK_EMPLOYEES}
          selected={cart.find((l) => l.lineId === editingLine)?.servingEmployees ?? []}
          onConfirm={(next) => { setLineEmployees(editingLine, next); setEditingLine(null); }}
        />
      )}

      <PaymentDialog
        locale={locale}
        open={sheet === 'payment'}
        onOpenChange={(open) => { if (!open) setSheet('none'); }}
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
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function WalletCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.08] p-4 shadow-xl shadow-black/30 backdrop-blur-xl">
      {children}
    </div>
  );
}

function BottomSheet({
  open,
  onClose,
  tall,
  children,
}: {
  open: boolean;
  onClose: () => void;
  tall?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-sm',
        'rounded-t-3xl border-t border-white/10 bg-[#111]/90 backdrop-blur-2xl',
        'transition-transform duration-300',
        open ? 'translate-y-0' : 'translate-y-full',
        tall ? 'max-h-[80dvh]' : 'max-h-[60dvh]',
        'flex flex-col overflow-hidden',
      )}
      role="dialog"
      aria-modal="true"
    >
      {children}
    </div>
  );
}

function SheetHandle() {
  return (
    <div className="flex justify-center pb-1 pt-3">
      <div className="h-1 w-10 rounded-full bg-white/20" />
    </div>
  );
}

function InfoChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.08] p-2 text-center">
      <p className="text-[10px] text-white/40">{label}</p>
      <p className="truncate text-xs font-semibold tabular-nums text-white/80">{value}</p>
    </div>
  );
}

function TotalRow({
  label,
  value,
  bold,
  accent,
  dimLabel,
}: {
  label: string;
  value: string;
  bold?: boolean;
  accent?: boolean;
  dimLabel?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className={cn('text-sm', dimLabel ? 'text-white/40' : bold ? 'font-semibold text-white' : 'text-white/70')}>
        {label}
      </span>
      <span className={cn('tabular-nums text-sm', accent ? 'font-bold text-violet-300' : bold ? 'font-semibold text-white' : 'text-white/60')}>
        {value}
      </span>
    </div>
  );
}

// ── Helper ─────────────────────────────────────────────────────────────────────

function generateOrderSn(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm   = String(now.getMonth() + 1).padStart(2, '0');
  const dd   = String(now.getDate()).padStart(2, '0');
  const seq  = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
  return `W${yyyy}${mm}${dd}${seq}`;
}
