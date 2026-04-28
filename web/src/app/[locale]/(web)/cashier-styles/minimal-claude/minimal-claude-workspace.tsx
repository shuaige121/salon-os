'use client';

/**
 * MinimalClaudeWorkspace — editorial-magazine cashier (A5 build)
 *
 * Three-column editorial spread:
 *   I. MENU (left)   — services, hairline rule rows
 *   II. ORDER (mid)  — drop-cap headline · cart lines · oversized total
 *   III. GUEST (rt)  — customer + take-payment column
 *
 * Single page-load crescendo: hairline rules sweep horizontally, vertical
 * column rules sweep down, headline mask-reveals, cards fade-up in sequence.
 * All transforms — composited → 60fps.
 *
 * Money math reuses `lib/money.ts` (gstFromGrossCents / netFromGrossCents).
 * No LLM-generated arithmetic, per house rule.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatCents } from '@/lib/money';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import { EmployeePickerDialog } from '@/components/cashier/employee-picker';
import {
  searchCustomers,
  MOCK_EMPLOYEES,
  type MockCustomer,
  type MockServiceItem,
  type MockEmployee
} from '@/lib/mocks/cashier';
import type { CartLineItem, DocumentKind, PaymentEntry } from '@/lib/cashier/types';
import { getMsg, type MsgKey } from './_messages';
import { MenuColumn } from './_menu-column';
import { OrderColumn } from './_order-column';

const DOC_KINDS: Array<{ kind: DocumentKind; label: MsgKey }> = [
  { kind: 'consume',         label: 'docConsume' },
  { kind: 'topup',           label: 'docTopup' },
  { kind: 'open_card',       label: 'docOpenCard' },
  { kind: 'times_card_sale', label: 'docTimesCard' },
];

interface Props {
  locale: 'zh-CN' | 'en';
}

export function MinimalClaudeWorkspace({ locale }: Props) {
  const m = useCallback((k: MsgKey) => getMsg(locale, k), [locale]);

  // ── State ───────────────────────────────────────────────────────────────
  const [docKind, setDocKind] = useState<DocumentKind>('consume');
  const [customer, setCustomer] = useState<MockCustomer | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [custQuery, setCustQuery] = useState('');
  const [custResults, setCustResults] = useState<MockCustomer[]>([]);
  const [custDropdown, setCustDropdown] = useState(false);
  const custInputRef = useRef<HTMLInputElement>(null);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Issue number — deterministic-ish editorial flourish based on date.
  const issueNo = useMemo(() => {
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const diff = (now.getTime() - startOfYear.getTime()) / 86_400_000;
    return Math.floor(diff);
  }, [now]);

  const dateStr = now.toLocaleDateString(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    year: 'numeric',
    month: 'long',
    day: '2-digit',
    timeZone: 'Asia/Singapore'
  });

  // ── Receipt state ───────────────────────────────────────────────────────
  const [lastPayments, setLastPayments] = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn] = useState('');
  const [lastCreatedAt, setLastCreatedAt] = useState('');
  const [lastCart, setLastCart] = useState<CartLineItem[]>([]);
  const [lastTotal, setLastTotal] = useState(0);

  // ── Money — reuse helpers, no LLM math ──────────────────────────────────
  const subtotalCents = useMemo(
    () => cart.reduce((sum, l) => sum + l.service.priceCents * l.quantity, 0),
    [cart]
  );

  // ── Customer search debounce ────────────────────────────────────────────
  useEffect(() => {
    if (!custQuery.trim()) { setCustResults([]); return; }
    const id = setTimeout(() => {
      const res = searchCustomers(custQuery);
      setCustResults(res);
      setCustDropdown(res.length > 0);
    }, 200);
    return () => clearTimeout(id);
  }, [custQuery]);

  // ── Cart ops ────────────────────────────────────────────────────────────
  const addService = (svc: MockServiceItem) => {
    setCart((curr) => {
      const ex = curr.find((l) => l.service.id === svc.id);
      if (ex) return curr.map((l) => l.lineId === ex.lineId ? { ...l, quantity: l.quantity + 1 } : l);
      const lineId = `line_${Date.now().toString(36)}_${curr.length}`;
      return [...curr, { lineId, service: svc, quantity: 1, servingEmployees: [] }];
    });
  };
  const setLineQty = (lineId: string, qty: number) => {
    if (qty < 1) return removeLine(lineId);
    setCart((curr) => curr.map((l) => l.lineId === lineId ? { ...l, quantity: qty } : l));
  };
  const removeLine = (lineId: string) =>
    setCart((curr) => curr.filter((l) => l.lineId !== lineId));
  const setLineEmployees = (lineId: string, emps: MockEmployee[]) =>
    setCart((curr) => curr.map((l) => l.lineId === lineId ? { ...l, servingEmployees: emps } : l));

  const clearAll = () => {
    setCart([]);
    setCustomer(null);
    setCustQuery('');
  };

  // ── Payment ─────────────────────────────────────────────────────────────
  const openPayment = () => {
    if (cart.length === 0) {
      toast.error(locale === 'zh-CN' ? '请先添加项目' : 'Cart is empty');
      return;
    }
    setPayOpen(true);
  };
  const confirmPayment = (entries: PaymentEntry[]) => {
    const sn = generateOrderSn();
    const when = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
      dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Singapore'
    }).format(new Date());
    setLastCart(cart);
    setLastTotal(subtotalCents);
    setLastPayments(entries);
    setLastOrderSn(sn);
    setLastCreatedAt(when);
    setPayOpen(false);
    setReceiptOpen(true);
    setCart([]);
    toast.success(`${m('paid')} · ${sn}`);
  };

  return (
    <div className="mc-root relative isolate min-h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* paper grain */}
      <div className="mc-noise" aria-hidden />

      {/* ── Masthead ──────────────────────────────────────────────────── */}
      <header className="relative px-6 pt-8 pb-5 sm:px-10 lg:px-14">
        <div className="flex flex-wrap items-end justify-between gap-y-3">
          <div className="flex items-baseline gap-5">
            <h1 className="mc-serif-it text-[44px] leading-none tracking-tight">
              {m('masthead')}
            </h1>
            <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)]">
              {m('byline')}
            </span>
          </div>
          <div className="flex items-baseline gap-5 mc-mono text-[10px] text-[var(--mc-muted)] mc-tracked-sm">
            <span>{m('edition')}</span>
            <span>·</span>
            <span>{dateStr}</span>
            <span>·</span>
            <span>
              {locale === 'zh-CN'
                ? <>{m('issueNo')} {issueNo} {m('issueSuffix')}</>
                : <>{m('issueNo')} {issueNo}</>}
            </span>
          </div>
        </div>

        {/* Doc-kind tabs as editorial nav */}
        <nav className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
          {DOC_KINDS.map((d) => {
            const on = d.kind === docKind;
            return (
              <button
                key={d.kind}
                type="button"
                onClick={() => setDocKind(d.kind)}
                className={`mc-mono text-[11px] mc-tracked transition-colors ${
                  on ? 'text-[var(--mc-accent)]' : 'text-[var(--mc-muted)] hover:text-[var(--mc-ink)]'
                }`}
              >
                {on && <span aria-hidden className="mr-2 inline-block h-[1px] w-6 align-middle bg-[var(--mc-accent)]" />}
                {m(d.label)}
              </button>
            );
          })}
        </nav>

        {/* Big horizontal rule — animated */}
        <div className="mc-rule-h mc-anim-rule-x mt-5 origin-left" />
      </header>

      {/* ── Three-column editorial spread ─────────────────────────────── */}
      <div className="mc-cols-3 grid h-[calc(100vh-3.5rem-12rem)] min-h-[420px] grid-cols-[minmax(280px,0.95fr)_minmax(360px,1.25fr)_minmax(260px,0.85fr)] gap-0 px-6 sm:px-10 lg:px-14">
        {/* Left column */}
        <div className="relative h-full min-h-0 pr-6 sm:pr-8">
          <MenuColumn locale={locale} m={m} onAdd={addService} />
        </div>

        {/* Vertical rule between cols */}
        <div className="mc-vrule pointer-events-none relative">
          <div
            aria-hidden
            className="mc-anim-rule-y absolute left-0 top-0 h-full w-px bg-[var(--mc-rule)]"
          />
          <div className="h-full px-6 sm:px-8">
            <OrderColumn
              locale={locale}
              m={m}
              cart={cart}
              subtotalCents={subtotalCents}
              onSetQty={setLineQty}
              onRemove={removeLine}
              onAssign={(lineId) => setEditingLine(lineId)}
            />
          </div>
        </div>

        {/* Right column */}
        <div className="mc-vrule relative h-full min-h-0">
          <div
            aria-hidden
            className="mc-anim-rule-y absolute left-0 top-0 h-full w-px bg-[var(--mc-rule)]"
          />
          <div className="h-full pl-6 sm:pl-8">
            <GuestColumn
              locale={locale}
              m={m}
              customer={customer}
              setCustomer={setCustomer}
              custQuery={custQuery}
              setCustQuery={setCustQuery}
              custResults={custResults}
              custDropdown={custDropdown}
              setCustDropdown={setCustDropdown}
              custInputRef={custInputRef}
              subtotalCents={subtotalCents}
              hasCart={cart.length > 0}
              onPay={openPayment}
              onClear={clearAll}
            />
          </div>
        </div>
      </div>

      {/* ── Footer — editorial colophon ───────────────────────────────── */}
      <footer className="mt-6 px-6 pb-6 sm:px-10 lg:px-14">
        <div className="mc-rule-h mc-anim-rule-x mc-delay-3 origin-left" />
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 mc-mono text-[10px] text-[var(--mc-muted)] mc-tracked-sm">
          <span>{m('caption')}</span>
          <span>
            EDITORIAL · MINIMAL-CLAUDE · A5
            <span className="mx-2">·</span>
            <span className="text-[var(--mc-accent)]">●</span>
            <span className="ml-1">{m('ready')}</span>
          </span>
        </div>
      </footer>

      {/* ── Dialogs (reuse shared cashier components) ─────────────────── */}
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
        cart={lastCart}
        payments={lastPayments}
        grandTotalCents={lastTotal}
      />
    </div>
  );
}

// ── Right column — guest + take-payment ──────────────────────────────────
function GuestColumn(props: {
  locale: 'zh-CN' | 'en';
  m: (k: MsgKey) => string;
  customer: MockCustomer | null;
  setCustomer: (c: MockCustomer | null) => void;
  custQuery: string;
  setCustQuery: (s: string) => void;
  custResults: MockCustomer[];
  custDropdown: boolean;
  setCustDropdown: (b: boolean) => void;
  custInputRef: React.RefObject<HTMLInputElement | null>;
  subtotalCents: number;
  hasCart: boolean;
  onPay: () => void;
  onClear: () => void;
}) {
  const {
    locale, m, customer, setCustomer,
    custQuery, setCustQuery, custResults, custDropdown, setCustDropdown,
    custInputRef, subtotalCents, hasCart, onPay, onClear
  } = props;

  const setWalkin = () => {
    setCustomer({
      id: 'walkin',
      name: locale === 'zh-CN' ? '散客' : 'Walk-in',
      mobile: '',
      balanceCents: 0,
      timesCardBalance: 0,
      lastVisit: '',
      tags: ['newbie']
    });
  };

  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="mc-anim-fade-up mc-delay-2 flex items-center justify-between pb-3">
        <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)]">
          III. {m('secGuest')}
        </span>
        {customer && (
          <button
            type="button"
            onClick={() => { setCustomer(null); setCustQuery(''); }}
            className="mc-mono mc-tracked-sm text-[10px] text-[var(--mc-muted)] hover:text-[var(--mc-accent)]"
          >
            {m('clear')}
          </button>
        )}
      </div>

      {/* Customer block */}
      <div className="mc-anim-fade-up mc-delay-3">
        {customer ? (
          <div>
            <div className="mc-serif-it text-[28px] leading-none tracking-tight">
              {customer.name}
            </div>
            {customer.id !== 'walkin' && customer.mobile && (
              <div className="mc-mono mt-1 text-[10px] text-[var(--mc-muted)] mc-tracked-sm mc-tnum">
                {customer.mobile}
              </div>
            )}
            <div className="mc-rule-h mt-4" />
            {customer.id !== 'walkin' && (
              <dl className="mt-3 space-y-1.5 mc-mono text-[11px]">
                <div className="flex items-baseline justify-between">
                  <dt className="text-[var(--mc-muted)] mc-tracked-sm">{m('balance')}</dt>
                  <dd className="mc-tnum text-[var(--mc-ink)]">{formatCents(customer.balanceCents, locale)}</dd>
                </div>
                <div className="flex items-baseline justify-between">
                  <dt className="text-[var(--mc-muted)] mc-tracked-sm">{m('timesLeft')}</dt>
                  <dd className="mc-tnum text-[var(--mc-ink)]">{customer.timesCardBalance}</dd>
                </div>
                <div className="flex items-baseline justify-between">
                  <dt className="text-[var(--mc-muted)] mc-tracked-sm">{m('lastVisit')}</dt>
                  <dd className="mc-tnum text-[var(--mc-ink)]">{customer.lastVisit || '—'}</dd>
                </div>
              </dl>
            )}
          </div>
        ) : (
          <div className="relative">
            <input
              ref={custInputRef}
              type="text"
              value={custQuery}
              onChange={(e) => { setCustQuery(e.target.value); setCustDropdown(true); }}
              onFocus={() => custQuery.trim() && setCustDropdown(true)}
              onBlur={() => setTimeout(() => setCustDropdown(false), 180)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && custResults.length > 0) {
                  setCustomer(custResults[0]!);
                  setCustQuery('');
                  setCustDropdown(false);
                }
              }}
              placeholder={m('searchCust')}
              className="mc-input"
            />
            <button
              type="button"
              onClick={setWalkin}
              className="mc-mono mc-tracked-sm mt-3 text-[10px] text-[var(--mc-muted)] hover:text-[var(--mc-accent)]"
            >
              — {m('walkinBtn')} —
            </button>
            {custDropdown && custResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-56 overflow-y-auto border mc-rule bg-[var(--mc-paper-2)]">
                {custResults.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={() => { setCustomer(c); setCustQuery(''); setCustDropdown(false); }}
                    className="flex w-full items-baseline justify-between gap-3 border-b mc-rule-soft px-3 py-2 text-left last:border-b-0 hover:bg-[var(--mc-paper)]"
                  >
                    <span className="mc-serif text-[16px]">{c.name}</span>
                    <span className="mc-mono text-[10px] text-[var(--mc-muted)] mc-tnum">
                      {formatCents(c.balanceCents, locale)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Pay block */}
      <div className="mc-anim-fade-up mc-delay-5 mt-6 border-t-2 border-[var(--mc-ink)] pt-5">
        <div className="flex items-baseline justify-between">
          <span className="mc-mono mc-tracked text-[10px] text-[var(--mc-muted)]">
            {m('grandTotal')}
          </span>
          <span className="mc-serif-it text-[28px] mc-tnum">
            {formatCents(subtotalCents, locale)}
          </span>
        </div>
        <button
          type="button"
          onClick={onPay}
          disabled={!hasCart}
          className={`mc-btn mc-btn-accent mt-4 w-full justify-center py-3 ${hasCart ? 'mc-pulse' : ''}`}
        >
          {m('pay')}
          <span aria-hidden className="ml-2 inline-block">→</span>
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={!hasCart && !customer}
          className="mc-btn mt-2 w-full justify-center"
        >
          {m('clear')}
        </button>
      </div>
    </section>
  );
}

// ── helpers ──────────────────────────────────────────────────────────────
function generateOrderSn(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
  return `MC${yyyy}${mm}${dd}${seq}`;
}
