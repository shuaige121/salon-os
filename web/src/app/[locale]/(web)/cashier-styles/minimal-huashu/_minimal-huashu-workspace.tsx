'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatCents } from '@/lib/money';
import { ClockQrDialog } from '@/components/cashier/clock-qr-dialog';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import {
  MOCK_CUSTOMERS,
  MOCK_EMPLOYEES,
  MOCK_SERVICES,
  searchCustomers,
  type MockCustomer,
  type MockEmployee,
  type MockServiceItem,
} from '@/lib/mocks/cashier';
import type { CartLineItem, DocumentKind, PaymentEntry } from '@/lib/cashier/types';
import { getMsg, type MinimalHuashuLocale, type MinimalHuashuMessages } from './_messages';

/**
 * Cashier · Huashu-Design 流派 18 — Kenya Hara《空的设计》
 *
 * 设计 hard-rules（与 A5 包豪斯极简明确反差）：
 *   · 80%+ 留白；列与列之间 0.5px 发丝线分隔，没有任何 border 框
 *   · 三层白：paper / paper-dim / paper-soft，肉眼可辨却不抢戏
 *   · 不用图标——用字（汉字"印 一 二 三"或英文"seal i ii iii"）
 *   · 一年只用一次的赤土（cinnamon var(--color-primary)）做唯一 accent
 *   · 序号 zh-CN 用汉字一二三，en 用罗马数字 i ii iii
 *   · 标题 Fraunces 衬线 + 大字距，呼吸感
 *
 * 桌面 1280×800：三列网格 [客 | 单据 | 索引]，列间 0.5px 发丝。
 * 移动 375×667：纵向叠堆——客→单据→索引→收款印（不横滚）。
 */

const DOC_KINDS: DocumentKind[] = ['consume', 'topup', 'open_card', 'times_card_sale'];

const ZH_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const EN_NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];

function ordinal(i: number, locale: MinimalHuashuLocale): string {
  const arr = locale === 'zh-CN' ? ZH_NUMERALS : EN_NUMERALS;
  return arr[i] ?? String(i + 1);
}

interface Props {
  locale: MinimalHuashuLocale;
}

export function MinimalHuashuWorkspace({ locale }: Props) {
  const msg = getMsg(locale);

  // —— state ——
  const [customer, setCustomer] = useState<MockCustomer | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [docKind, setDocKind] = useState<DocumentKind>('consume');
  const [query, setQuery] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lastPayments, setLastPayments] = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn] = useState('');
  const [lastCreatedAt, setLastCreatedAt] = useState('');
  const [lastCart, setLastCart] = useState<CartLineItem[]>([]);
  const [lastTotal, setLastTotal] = useState(0);

  // —— derived ——
  const subtotalCents = useMemo(
    () => cart.reduce((s, l) => s + l.service.priceCents * l.quantity, 0),
    [cart],
  );
  const itemCount = cart.reduce((n, l) => n + l.quantity, 0);

  /** Group services by category — order fixed for the index aesthetic. */
  const groupedServices = useMemo(() => {
    const order: MockServiceItem['category'][] = [
      'haircut',
      'color',
      'perm',
      'spa',
      'nail',
      'other',
    ];
    return order.map((cat) => ({
      cat,
      items: MOCK_SERVICES.filter(
        (s) =>
          s.category === cat &&
          (!query.trim() ||
            s.name.includes(query) ||
            s.nameEn.toLowerCase().includes(query.trim().toLowerCase())),
      ),
    })).filter((g) => g.items.length > 0);
  }, [query]);

  const customerResults = useMemo(
    () => (query.trim() ? searchCustomers(query) : []),
    [query],
  );

  // —— actions ——
  const addService = (svc: MockServiceItem) => {
    setCart((curr) => {
      const existing = curr.find((l) => l.service.id === svc.id);
      if (existing) {
        return curr.map((l) =>
          l.lineId === existing.lineId ? { ...l, quantity: l.quantity + 1 } : l,
        );
      }
      const lineId = `mh_${Date.now().toString(36)}_${curr.length}`;
      // Default: assign first stylist as a placeholder (UI only — never compute money).
      const firstEmp: MockEmployee | undefined = MOCK_EMPLOYEES[0];
      return [
        ...curr,
        {
          lineId,
          service: svc,
          quantity: 1,
          servingEmployees: firstEmp ? [firstEmp] : [],
        },
      ];
    });
  };

  const removeLine = (lineId: string) =>
    setCart((c) => c.filter((l) => l.lineId !== lineId));

  const openPay = () => {
    if (cart.length === 0) {
      toast(msg.actions.payEmpty);
      return;
    }
    setPayOpen(true);
  };

  const confirmPayment = (entries: PaymentEntry[]) => {
    const sn = generateOrderSn();
    const when = formatOrderStamp(locale);
    setLastCart(cart);
    setLastTotal(subtotalCents);
    setLastPayments(entries);
    setLastOrderSn(sn);
    setLastCreatedAt(when);
    setPayOpen(false);
    setReceiptOpen(true);
    toast(`✓ ${sn}`);
    setCart([]);
  };

  // ── render ────────────────────────────────────────────────
  return (
    <div
      className={cn(
        // 容器：占满主区，纸白底；用 serif 做一切大字
        'flex min-h-[calc(100vh-4rem)] flex-col font-serif',
      )}
      style={{
        // 三层白由 token 控制——亮模式米白纸感，暗模式深木墨色
        background: 'var(--color-background)',
        color: 'var(--color-foreground)',
      }}
    >
      {/* ── 顶部：店名 · 标题 · 时间章 ── */}
      <Header msg={msg} locale={locale} onClock={() => setQrOpen(true)} />

      {/* ── 单据类型 · 极简横切 tab（无背景、只用下划线） ── */}
      <DocKindStrip msg={msg} value={docKind} onChange={setDocKind} />

      {/* ── 主三列：1280×800 三列；窄屏纵向叠堆 ── */}
      <main
        className={cn(
          'mx-auto w-full max-w-[1280px] flex-1 px-6 pb-10 pt-8',
          'lg:px-12',
        )}
      >
        <div
          className={cn(
            'grid gap-x-12 gap-y-12',
            // 单列移动；中宽 2 列；桌面 3 列（顾客 / 购物车 / 服务索引）
            'grid-cols-1 md:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1fr]',
          )}
        >
          {/* 左 · 顾客 */}
          <CustomerColumn
            locale={locale}
            msg={msg}
            customer={customer}
            onChange={setCustomer}
            query={query}
            setQuery={setQuery}
            customerResults={customerResults}
          />

          {/* 中 · 单据（购物车） */}
          <CartColumn
            locale={locale}
            msg={msg}
            cart={cart}
            docKind={docKind}
            subtotalCents={subtotalCents}
            itemCount={itemCount}
            onRemove={removeLine}
            onPay={openPay}
          />

          {/* 右 · 服务索引 */}
          <ServiceIndex
            locale={locale}
            msg={msg}
            grouped={groupedServices}
            onAdd={addService}
          />
        </div>
      </main>

      {/* ── 底部：五步进度 · 汉字/罗马数字 ── */}
      <Footer msg={msg} locale={locale} cart={cart} customer={customer} />

      {/* dialogs */}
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
        storeName={msg.storeName}
        createdAt={lastCreatedAt}
        customer={customer}
        cart={lastCart}
        payments={lastPayments}
        grandTotalCents={lastTotal}
      />
      <ClockQrDialog open={qrOpen} onOpenChange={setQrOpen} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Sub-pieces — kept inline for one-file legibility per Hara's "system over fragments"
// ─────────────────────────────────────────────────────────────

const HAIRLINE = '0.5px solid var(--color-border)';

function Header({
  msg,
  locale,
  onClock,
}: {
  msg: MinimalHuashuMessages;
  locale: MinimalHuashuLocale;
  onClock: () => void;
}) {
  const stamp = formatStampHeader(locale);
  return (
    <header
      className={cn(
        'mx-auto grid w-full max-w-[1280px] items-baseline px-6 pb-8 pt-12 lg:px-12 lg:pt-16',
        'grid-cols-2 md:grid-cols-[1fr_auto_1fr]',
      )}
      style={{ borderBottom: HAIRLINE }}
    >
      <div className="font-sans text-[10px] uppercase tracking-[0.4em] text-foreground-soft">
        {msg.storeName}
      </div>
      <h1
        className="hidden text-center text-2xl font-extralight tracking-[0.5em] md:block"
        style={{ color: 'var(--color-foreground)' }}
      >
        {msg.title}
      </h1>
      <div className="flex items-baseline justify-end gap-6 font-sans text-[10px] uppercase tracking-[0.4em] text-foreground-soft">
        <span className="tabular-nums">{stamp}</span>
        <button
          type="button"
          onClick={onClock}
          className="cursor-pointer underline-offset-4 hover:underline"
          style={{ color: 'var(--color-primary)' }}
        >
          {msg.actions.clockQr}
        </button>
      </div>
    </header>
  );
}

function DocKindStrip({
  msg,
  value,
  onChange,
}: {
  msg: MinimalHuashuMessages;
  value: DocumentKind;
  onChange: (next: DocumentKind) => void;
}) {
  return (
    <div
      className="mx-auto w-full max-w-[1280px] px-6 lg:px-12"
      style={{ borderBottom: HAIRLINE }}
    >
      <div
        className="flex items-center justify-center gap-10 py-6 md:gap-16"
        role="tablist"
      >
        {DOC_KINDS.map((k) => {
          const active = k === value;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(k)}
              className={cn(
                'cursor-pointer pb-2 text-xs font-light tracking-[0.4em] transition-colors duration-300',
                active
                  ? 'text-foreground'
                  : 'text-foreground-soft hover:text-foreground',
              )}
              style={{
                borderBottom: active
                  ? '0.5px solid var(--color-primary)'
                  : '0.5px solid transparent',
              }}
            >
              {msg.docType[k]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CustomerColumn({
  locale,
  msg,
  customer,
  onChange,
  query,
  setQuery,
  customerResults,
}: {
  locale: MinimalHuashuLocale;
  msg: MinimalHuashuMessages;
  customer: MockCustomer | null;
  onChange: (c: MockCustomer | null) => void;
  query: string;
  setQuery: (s: string) => void;
  customerResults: MockCustomer[];
}) {
  return (
    <section className="lg:pr-2">
      <Stamp>{msg.columns.customer}</Stamp>

      {customer ? (
        <div className="mt-7">
          <div className="text-[2.5rem] font-extralight leading-tight tracking-wide">
            {customer.name}
          </div>
          <div className="mt-1 font-mono text-[12px] tracking-[0.18em] text-foreground-soft">
            {customer.mobile || '—'}
          </div>

          <dl
            className="mt-12 grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-4 pt-6"
            style={{ borderTop: HAIRLINE }}
          >
            <DtDd label={msg.customer.balance}>
              <span className="font-light tabular-nums">
                {formatCents(customer.balanceCents, locale)}
              </span>
            </DtDd>
            <DtDd label={msg.customer.timesCard}>
              <span className="font-light tabular-nums">
                {customer.timesCardBalance}{' '}
                <span className="text-[11px] tracking-[0.2em] text-foreground-soft">
                  {msg.customer.timesUnit}
                </span>
              </span>
            </DtDd>
            <DtDd label={msg.customer.lastVisit}>
              <span className="font-light tabular-nums">{customer.lastVisit}</span>
            </DtDd>
            <DtDd label={msg.customer.tags}>
              <span className="text-sm italic text-foreground-soft">
                {customer.tags.join(' · ') || '—'}
              </span>
            </DtDd>
          </dl>

          <button
            type="button"
            onClick={() => onChange(null)}
            className="mt-10 cursor-pointer font-sans text-[10px] uppercase tracking-[0.45em] text-foreground-soft underline-offset-4 hover:text-foreground hover:underline"
          >
            {msg.customer.clear}
          </button>
        </div>
      ) : (
        <div className="mt-7 flex flex-col gap-5">
          <div className="text-[2rem] font-extralight italic leading-tight text-foreground-soft">
            {msg.customer.empty}
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={msg.customer.searchPlaceholder}
            className="w-full bg-transparent py-2 font-sans text-sm tracking-wide text-foreground placeholder:text-foreground-soft focus:outline-none"
            style={{ borderBottom: HAIRLINE }}
          />
          {customerResults.length > 0 && (
            <ul className="mt-1 flex flex-col">
              {customerResults.slice(0, 5).map((c) => (
                <li
                  key={c.id}
                  style={{ borderBottom: HAIRLINE }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChange(c);
                      setQuery('');
                    }}
                    className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-baseline py-3 text-left transition-opacity hover:opacity-100"
                  >
                    <span className="text-base font-light tracking-wide">{c.name}</span>
                    <span className="font-mono text-[11px] tracking-[0.15em] text-foreground-soft">
                      {c.mobile.replace('+65 ', '')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* 散客快捷 */}
          <button
            type="button"
            onClick={() =>
              onChange({
                id: 'walkin',
                name: msg.customer.walkin,
                mobile: '',
                balanceCents: 0,
                timesCardBalance: 0,
                lastVisit: '',
                tags: [],
              } as unknown as MockCustomer)
            }
            className="mt-2 cursor-pointer self-start font-sans text-[10px] uppercase tracking-[0.45em] underline-offset-4 hover:underline"
            style={{ color: 'var(--color-primary)' }}
          >
            — {msg.customer.walkin}
          </button>

          {/* 兜底：直接列出几位 mock customer 让设计 reviewer 一眼能选 */}
          {!query.trim() && (
            <ul
              className="mt-6 flex flex-col"
              aria-label="recent customers"
            >
              {MOCK_CUSTOMERS.slice(0, 4).map((c) => (
                <li key={c.id} style={{ borderBottom: HAIRLINE }}>
                  <button
                    type="button"
                    onClick={() => onChange(c)}
                    className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-baseline py-2.5 text-left"
                  >
                    <span className="text-sm font-light text-foreground-soft">
                      {c.name}
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.2em] text-foreground-soft">
                      {c.mobile.replace('+65 ', '')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function CartColumn({
  locale,
  msg,
  cart,
  docKind,
  subtotalCents,
  itemCount,
  onRemove,
  onPay,
}: {
  locale: MinimalHuashuLocale;
  msg: MinimalHuashuMessages;
  cart: CartLineItem[];
  docKind: DocumentKind;
  subtotalCents: number;
  itemCount: number;
  onRemove: (id: string) => void;
  onPay: () => void;
}) {
  return (
    <section
      className="lg:px-10"
      style={{
        // lg 时左右各一条发丝线，营造册页夹页的感觉
        borderLeft: 'none',
        borderRight: 'none',
      }}
    >
      {/* lg breakpoint 时给两条发丝边——用 utility 是做不到 0.5px 的，单独给 */}
      <div
        className={cn(
          'flex h-full flex-col',
          // 桌面让两条线挂上来
          'lg:relative lg:[&::before]:absolute lg:[&::before]:inset-y-0 lg:[&::before]:left-0 lg:[&::before]:content-[""] lg:[&::after]:absolute lg:[&::after]:inset-y-0 lg:[&::after]:right-0 lg:[&::after]:content-[""]',
        )}
        style={
          {
            // 通过 inline style 注入两条 0.5px 伪元素的颜色（用 var）
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ['--hair' as any]: 'var(--color-border)',
          } as React.CSSProperties
        }
      >
        <Stamp align="center">
          {msg.columns.doc} · {msg.docType[docKind]}
        </Stamp>

        {cart.length === 0 ? (
          <div className="mt-16 flex flex-1 flex-col items-center justify-center px-6 text-center">
            <p className="max-w-xs text-base font-light italic leading-relaxed text-foreground-soft">
              {msg.cart.empty}
            </p>
          </div>
        ) : (
          <ol className="mt-7 flex flex-col">
            {cart.map((line, idx) => {
              const total = line.service.priceCents * line.quantity;
              const empNames = line.servingEmployees.map((e) => e.name).join(' · ');
              return (
                <li
                  key={line.lineId}
                  className="grid grid-cols-[2rem_1fr_auto] items-baseline gap-x-8 py-7"
                  style={{ borderBottom: HAIRLINE }}
                >
                  <span className="font-sans text-[12px] tracking-[0.3em] text-foreground-soft">
                    {ordinal(idx, locale)}
                  </span>
                  <div>
                    <span className="text-[1.35rem] font-extralight tracking-wide">
                      {locale === 'en' ? line.service.nameEn : line.service.name}
                    </span>
                    <span className="ml-4 font-mono text-[12px] tracking-[0.2em] text-foreground-soft">
                      {msg.cart.qty}
                      {line.quantity}
                    </span>
                    {empNames && (
                      <span className="mt-2 block font-sans text-[10px] uppercase tracking-[0.3em] text-foreground-soft">
                        — {empNames}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-5">
                    <span className="font-mono text-[1.05rem] font-light tabular-nums">
                      {formatCents(total, locale).replace('SGD', '').replace('S$', '').trim()}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemove(line.lineId)}
                      className="cursor-pointer font-sans text-[10px] uppercase tracking-[0.4em] text-foreground-soft underline-offset-4 hover:text-foreground hover:underline"
                      aria-label={msg.cart.remove}
                    >
                      {msg.cart.remove}
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {/* 合计 */}
        <div
          className="mt-12 grid grid-cols-[auto_1fr_auto] items-baseline gap-x-8 pt-8"
          style={{ borderTop: '0.5px solid var(--color-foreground-soft)' }}
        >
          <span className="font-sans text-[10px] uppercase tracking-[0.5em] text-foreground-soft">
            {msg.cart.total}
            {itemCount > 0 && (
              <span className="ml-3 normal-case tracking-[0.2em] text-foreground-soft/70">
                · {itemCount}
              </span>
            )}
          </span>
          <span aria-hidden />
          <span
            className="font-light tabular-nums"
            style={{ fontSize: '3rem', letterSpacing: '-0.02em', lineHeight: 1 }}
          >
            <em
              className="not-italic"
              style={{
                fontStyle: 'italic',
                color: 'var(--color-primary)',
                fontSize: '0.5em',
                marginRight: '0.4em',
                letterSpacing: '0.1em',
                verticalAlign: '0.4em',
              }}
            >
              S$
            </em>
            {(subtotalCents / 100).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>

        {/* 收款印 — 唯一的 accent 元素 */}
        <div className="mt-10 flex justify-end">
          <button
            type="button"
            onClick={onPay}
            disabled={cart.length === 0}
            className={cn(
              'group inline-flex items-center gap-7 px-11 py-4 transition-colors duration-300',
              'cursor-pointer disabled:cursor-not-allowed disabled:opacity-30',
            )}
            style={{
              border: '0.5px solid var(--color-primary)',
              color: 'var(--color-primary)',
              fontFamily: 'var(--font-serif)',
              fontStyle: 'italic',
              letterSpacing: '0.5em',
              textTransform: 'uppercase',
              fontSize: '14px',
            }}
            onMouseEnter={(e) => {
              if (cart.length === 0) return;
              const el = e.currentTarget;
              el.style.background = 'var(--color-primary)';
              el.style.color = 'var(--color-primary-fg)';
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget;
              el.style.background = 'transparent';
              el.style.color = 'var(--color-primary)';
            }}
          >
            <span>{msg.actions.pay}</span>
            <span
              style={{
                fontFamily: '"Songti SC", "STSong", "Noto Serif SC", serif',
                fontStyle: 'normal',
                letterSpacing: 0,
                fontSize: '22px',
              }}
            >
              {locale === 'zh-CN' ? msg.actions.paySeal : 'seal'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}

function ServiceIndex({
  locale,
  msg,
  grouped,
  onAdd,
}: {
  locale: MinimalHuashuLocale;
  msg: MinimalHuashuMessages;
  grouped: { cat: MockServiceItem['category']; items: MockServiceItem[] }[];
  onAdd: (s: MockServiceItem) => void;
}) {
  return (
    <section className="lg:pl-2">
      <Stamp>{msg.services.heading}</Stamp>

      <div className="mt-7 flex flex-col gap-9">
        {grouped.map(({ cat, items }) => (
          <div key={cat}>
            <h3 className="mb-3 font-sans text-[10px] uppercase tracking-[0.55em] text-foreground-soft">
              {msg.services.categories[cat]}
            </h3>
            <ul className="flex flex-col">
              {items.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onAdd(s)}
                    className={cn(
                      'group grid w-full cursor-pointer grid-cols-[1fr_auto] items-baseline gap-3 py-3 text-left transition-colors duration-200',
                      'hover:bg-[color:var(--color-surface)]',
                    )}
                  >
                    <span className="text-[15px] font-light tracking-wide">
                      {locale === 'en' ? s.nameEn : s.name}
                    </span>
                    <span className="font-mono text-[12px] tabular-nums tracking-[0.05em] text-foreground-soft">
                      {(s.priceCents / 100).toFixed(2)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Footer({
  msg,
  locale,
  cart,
  customer,
}: {
  msg: MinimalHuashuMessages;
  locale: MinimalHuashuLocale;
  cart: CartLineItem[];
  customer: MockCustomer | null;
}) {
  const steps = [
    { key: 'one' as const, active: !!customer },
    { key: 'two' as const, active: cart.length > 0 },
    { key: 'three' as const, active: cart.length > 0 },
    { key: 'four' as const, active: false },
    { key: 'five' as const, active: false },
  ];

  return (
    <footer
      className="mx-auto w-full max-w-[1280px] px-6 pb-10 pt-6 lg:px-12"
      style={{ borderTop: HAIRLINE }}
    >
      <nav className="flex flex-wrap items-baseline justify-center gap-x-12 gap-y-3 md:gap-x-16">
        {steps.map((s, i) => (
          <span
            key={s.key}
            className={cn(
              'flex items-baseline gap-3 font-sans text-[11px] uppercase tracking-[0.35em] transition-colors',
              s.active ? 'text-foreground' : 'text-foreground-soft',
            )}
          >
            <span
              className="font-serif italic"
              style={{
                color: s.active ? 'var(--color-primary)' : 'var(--color-muted)',
                fontStyle: 'italic',
                fontSize: '13px',
              }}
            >
              {ordinal(i, locale)}
            </span>
            {msg.steps[s.key]}
          </span>
        ))}
      </nav>
    </footer>
  );
}

// ── tiny presentational atoms ────────────────────────────────────────────

function Stamp({
  children,
  align = 'left',
}: {
  children: React.ReactNode;
  align?: 'left' | 'center';
}) {
  return (
    <div
      className={cn(
        'font-sans text-[10px] uppercase tracking-[0.55em] text-foreground-soft',
        align === 'center' && 'text-center',
      )}
    >
      {children}
    </div>
  );
}

function DtDd({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt className="font-sans text-[10px] uppercase tracking-[0.3em] text-foreground-soft">
        {label}
      </dt>
      <dd className="text-right text-[18px] font-light text-foreground">{children}</dd>
    </>
  );
}

// ── helpers ──────────────────────────────────────────────────────────────

function generateOrderSn(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
  return `H${yyyy}${mm}${dd}${seq}`;
}

function formatOrderStamp(locale: MinimalHuashuLocale): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Singapore',
  }).format(new Date());
}

function formatStampHeader(locale: MinimalHuashuLocale): string {
  // ALWAYS render server+client identically — date+time live in state? No,
  // header is a pure SSR-friendly string here. Use deterministic 'now'.
  // To avoid hydration mismatch we fix to date only.
  const d = new Date();
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Singapore',
  })
    .format(d)
    .replace(/\//g, '·');
}
