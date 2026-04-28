'use client';

/**
 * MRRJWorkspace — 茂日致敬 (mrrj-tribute) POS 收银界面
 *
 * 设计哲学：致敬中国茂日 mrrjvip 老 ERP 风格
 * - 信息密度极高、一屏全显
 * - 顶部系统栏 + 功能导航 tab（F1-F4 热键提示）
 * - 左侧服务选择表格 + 右侧明细表格
 * - 右下客户区 + 付款区
 * - 底部状态栏（系统状态 + 热键提示）
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatCents, gstFromGrossCents, netFromGrossCents } from '@/lib/money';
import { PaymentDialog } from '@/components/cashier/payment-dialog';
import { ReceiptPreview } from '@/components/cashier/receipt-preview';
import { EmployeePickerDialog } from '@/components/cashier/employee-picker';
import { searchCustomers, MOCK_SERVICES, MOCK_EMPLOYEES, type MockCustomer, type MockServiceItem, type MockEmployee } from '@/lib/mocks/cashier';
import type { CartLineItem, DocumentKind, PaymentEntry } from '@/lib/cashier/types';
import { getMsg, type MsgKey } from './_messages';

// ── Category list ─────────────────────────────────────────────────────────────
const CATEGORIES: Array<MockServiceItem['category'] | 'all'> = [
  'all', 'haircut', 'color', 'perm', 'spa', 'nail', 'other'
];

const CAT_KEY_MAP: Record<MockServiceItem['category'] | 'all', MsgKey> = {
  all: 'svcCatAll',
  haircut: 'svcCatHaircut',
  color: 'svcCatColor',
  perm: 'svcCatPerm',
  spa: 'svcCatSpa',
  nail: 'svcCatNail',
  other: 'svcCatOther',
};

const DOC_KINDS: Array<{ kind: DocumentKind; fkey: string; msgKey: MsgKey }> = [
  { kind: 'consume',         fkey: 'F1', msgKey: 'navConsume' },
  { kind: 'topup',           fkey: 'F2', msgKey: 'navTopup' },
  { kind: 'open_card',       fkey: 'F3', msgKey: 'navOpenCard' },
  { kind: 'times_card_sale', fkey: 'F4', msgKey: 'navTimesCard' },
];

// ── Props ─────────────────────────────────────────────────────────────────────
interface MRRJWorkspaceProps {
  locale: 'zh-CN' | 'en';
}

// ── Component ─────────────────────────────────────────────────────────────────
export function MRRJWorkspace({ locale }: MRRJWorkspaceProps) {
  const m = useCallback((key: MsgKey) => getMsg(locale, key), [locale]);

  // State
  const [docKind, setDocKind] = useState<DocumentKind>('consume');
  const [customer, setCustomer] = useState<MockCustomer | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [svcSearch, setSvcSearch] = useState('');
  const [svcCat, setSvcCat] = useState<MockServiceItem['category'] | 'all'>('all');
  const [custQuery, setCustQuery] = useState('');
  const [custResults, setCustResults] = useState<MockCustomer[]>([]);
  const [custDropdown, setCustDropdown] = useState(false);
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [lastPayments, setLastPayments] = useState<PaymentEntry[]>([]);
  const [lastOrderSn, setLastOrderSn] = useState('');
  const [lastCreatedAt, setLastCreatedAt] = useState('');
  const [lastCartSnapshot, setLastCartSnapshot] = useState<CartLineItem[]>([]);
  const [lastTotalCents, setLastTotalCents] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const custInputRef = useRef<HTMLInputElement>(null);
  const svcSearchRef = useRef<HTMLInputElement>(null);

  // Clock tick
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const dateStr = now.toLocaleDateString(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Singapore'
  });
  const timeStr = now.toLocaleTimeString(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Singapore'
  });

  // Computed totals — no manual math, reuse existing helpers
  const subtotalCents = useMemo(
    () => cart.reduce((sum, l) => sum + l.service.priceCents * l.quantity, 0),
    [cart]
  );
  const gstCents = gstFromGrossCents(subtotalCents);
  const netCents = netFromGrossCents(subtotalCents);

  // Filtered services
  const filteredSvc = useMemo(() => {
    return MOCK_SERVICES.filter((s) => {
      if (svcCat !== 'all' && s.category !== svcCat) return false;
      const q = svcSearch.trim().toLowerCase();
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.nameEn.toLowerCase().includes(q);
    });
  }, [svcCat, svcSearch]);

  // Customer debounce search
  useEffect(() => {
    if (!custQuery.trim()) { setCustResults([]); return; }
    const id = setTimeout(() => {
      const res = searchCustomers(custQuery);
      setCustResults(res);
      setCustDropdown(res.length > 0);
    }, 200);
    return () => clearTimeout(id);
  }, [custQuery]);

  // Cart ops
  const addService = (svc: MockServiceItem) => {
    setCart((curr) => {
      const ex = curr.find((l) => l.service.id === svc.id);
      if (ex) return curr.map((l) => l.lineId === ex.lineId ? { ...l, quantity: l.quantity + 1 } : l);
      const lineId = `line_${Date.now().toString(36)}_${curr.length}`;
      return [...curr, { lineId, service: svc, quantity: 1, servingEmployees: [] }];
    });
    setStatus(m('statusCartUpdated'));
  };

  const setLineQty = (lineId: string, qty: number) => {
    if (qty < 1) return removeLine(lineId);
    setCart((curr) => curr.map((l) => l.lineId === lineId ? { ...l, quantity: qty } : l));
  };

  const removeLine = (lineId: string) => setCart((curr) => curr.filter((l) => l.lineId !== lineId));

  const setLineEmployees = (lineId: string, emps: MockEmployee[]) =>
    setCart((curr) => curr.map((l) => l.lineId === lineId ? { ...l, servingEmployees: emps } : l));

  const clearCart = () => {
    setCart([]);
    setCustomer(null);
    setCustQuery('');
    setStatus(m('statusReady'));
  };

  const setStatus = (msg: string) => setStatusMsg(msg);

  // Doc kind change
  const switchDoc = (kind: DocumentKind) => {
    setDocKind(kind);
    setStatus(m(DOC_KINDS.find(d => d.kind === kind)?.msgKey ?? 'statusReady'));
  };

  // Payment
  const openPayment = () => {
    if (cart.length === 0) { toast.error(locale === 'zh-CN' ? '请先添加消费项目' : 'Cart is empty'); return; }
    setPayOpen(true);
  };

  const confirmPayment = (entries: PaymentEntry[]) => {
    const sn = generateOrderSn();
    const when = new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-SG' : 'en-SG', {
      dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Singapore'
    }).format(new Date());
    setLastCartSnapshot(cart);
    setLastTotalCents(subtotalCents);
    setLastPayments(entries);
    setLastOrderSn(sn);
    setLastCreatedAt(when);
    setPayOpen(false);
    setReceiptOpen(true);
    setCart([]);
    setStatus(`${m('statusPaid')} — ${sn}`);
    toast.success(`${locale === 'zh-CN' ? '收款成功' : 'Payment confirmed'} ${sn}`);
  };

  // Keyboard shortcuts (F1-F5, F12, Ins)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't intercept inside inputs
      const tag = (e.target as HTMLElement).tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA';

      switch (e.key) {
        case 'F1': e.preventDefault(); switchDoc('consume'); break;
        case 'F2': e.preventDefault(); switchDoc('topup'); break;
        case 'F3': e.preventDefault(); switchDoc('open_card'); break;
        case 'F4': e.preventDefault(); switchDoc('times_card_sale'); break;
        case 'F5': e.preventDefault(); openPayment(); break;
        case 'F12': e.preventDefault(); clearCart(); break;
        case 'Insert': e.preventDefault();
          setCustomer({ id: 'walkin', name: locale === 'zh-CN' ? '散客' : 'Walk-in', mobile: '', balanceCents: 0, timesCardBalance: 0, lastVisit: '', tags: ['newbie'] });
          break;
        case 'Escape':
          if (!isInput) { setPayOpen(false); setReceiptOpen(false); }
          break;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, cart]);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden bg-[#f0f0e8] font-mono text-xs text-[#1a1a1a] dark:bg-[#0d1117] dark:text-[#c9d1d9]">

      {/* ── System Title Bar ──────────────────────────────────────────────── */}
      <div className="flex shrink-0 items-center justify-between border-b-2 border-[#8b0000] bg-[#8b0000] px-2 py-0.5 text-[11px] text-white dark:border-[#6b0000] dark:bg-[#2d0000]">
        <span className="font-bold tracking-wider">{m('sysTitle')}</span>
        <div className="flex gap-4 tabular-nums">
          <span>{m('sysStore')}: Dan Hana · Chinatown</span>
          <span>{m('sysUser')}: Admin</span>
          <span>{dateStr} {timeStr}</span>
        </div>
      </div>

      {/* ── Doc Type Nav Tabs ─────────────────────────────────────────────── */}
      <div className="flex shrink-0 gap-0 border-b border-[#999] bg-[#d4d0c8] dark:border-[#444] dark:bg-[#161b22]">
        {DOC_KINDS.map(({ kind, msgKey }) => (
          <button
            key={kind}
            type="button"
            onClick={() => switchDoc(kind)}
            className={cn(
              'border-r border-[#999] px-4 py-1.5 text-[11px] font-bold tracking-wide transition-colors dark:border-[#444]',
              docKind === kind
                ? 'bg-[#8b0000] text-white dark:bg-[#6b0000]'
                : 'text-[#333] hover:bg-[#bbb] dark:text-[#aaa] dark:hover:bg-[#21262d]'
            )}
          >
            {m(msgKey)}
          </button>
        ))}
        <div className="flex flex-1 items-center justify-end px-2">
          <span className="text-[10px] text-[#666] dark:text-[#666]">
            {locale === 'zh-CN' ? `当前单据: ${m(DOC_KINDS.find(d => d.kind === docKind)?.msgKey ?? 'navConsume')}` : `Doc: ${m(DOC_KINDS.find(d => d.kind === docKind)?.msgKey ?? 'navConsume')}`}
          </span>
        </div>
      </div>

      {/* ── Main Body ─────────────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 gap-0 overflow-hidden">

        {/* Left: Service picker (w-72 on desktop, collapsible on mobile) */}
        <div className="flex w-64 shrink-0 flex-col border-r-2 border-[#999] bg-[#e8e4dc] dark:border-[#333] dark:bg-[#161b22] sm:w-72">

          {/* Service section header */}
          <div className="flex items-center justify-between border-b border-[#aaa] bg-[#d4d0c8] px-2 py-1 dark:border-[#333] dark:bg-[#21262d]">
            <span className="font-bold text-[#8b0000] dark:text-[#ff6b6b]">{m('svcTitle')}</span>
          </div>

          {/* Search + category filter */}
          <div className="border-b border-[#bbb] bg-[#d4d0c8] p-1 dark:border-[#333] dark:bg-[#1c2128]">
            <input
              ref={svcSearchRef}
              type="text"
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
              placeholder={m('svcSearch')}
              className="w-full border border-[#999] bg-white px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-[#8b0000] dark:border-[#444] dark:bg-[#0d1117] dark:text-[#c9d1d9]"
            />
            <div className="mt-1 flex flex-wrap gap-0.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSvcCat(cat)}
                  className={cn(
                    'border px-1.5 py-0 text-[10px] font-bold',
                    svcCat === cat
                      ? 'border-[#8b0000] bg-[#8b0000] text-white dark:border-[#ff6b6b] dark:bg-[#6b0000]'
                      : 'border-[#aaa] bg-white text-[#333] hover:bg-[#ddd] dark:border-[#555] dark:bg-[#21262d] dark:text-[#aaa]'
                  )}
                >
                  {m(CAT_KEY_MAP[cat])}
                </button>
              ))}
            </div>
          </div>

          {/* Service table */}
          <div className="flex-1 overflow-y-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[#c8c4bc] dark:bg-[#21262d]">
                <tr>
                  <th className="w-6 border border-[#bbb] px-1 py-0.5 text-center font-bold dark:border-[#333]">{m('svcColNo')}</th>
                  <th className="border border-[#bbb] px-1 py-0.5 text-left font-bold dark:border-[#333]">{m('svcColName')}</th>
                  <th className="w-16 border border-[#bbb] px-1 py-0.5 text-right font-bold dark:border-[#333]">{m('svcColPrice')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredSvc.map((svc, idx) => (
                  <tr
                    key={svc.id}
                    onClick={() => addService(svc)}
                    className="cursor-pointer hover:bg-[#d4d0c8] dark:hover:bg-[#21262d]"
                  >
                    <td className="border border-[#d0ccc4] px-1 py-0.5 text-center text-[#666] tabular-nums dark:border-[#333] dark:text-[#888]">{idx + 1}</td>
                    <td className="border border-[#d0ccc4] px-1 py-0.5 dark:border-[#333]">
                      <span className="block truncate">{locale === 'en' ? svc.nameEn : svc.name}</span>
                    </td>
                    <td className="border border-[#d0ccc4] px-1 py-0.5 text-right tabular-nums dark:border-[#333]">
                      {formatCents(svc.priceCents, locale)}
                    </td>
                  </tr>
                ))}
                {filteredSvc.length === 0 && (
                  <tr>
                    <td colSpan={3} className="border border-[#d0ccc4] px-2 py-3 text-center text-[#888] dark:border-[#333] dark:text-[#666]">
                      {m('custNotFound')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Center: Cart + Customer + Totals */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">

          {/* Cart table */}
          <div className="flex min-h-0 flex-1 flex-col border-b border-[#aaa] dark:border-[#333]">
            <div className="flex items-center justify-between border-b border-[#bbb] bg-[#d4d0c8] px-2 py-1 dark:border-[#333] dark:bg-[#21262d]">
              <span className="font-bold text-[#8b0000] dark:text-[#ff6b6b]">{m('cartTitle')}</span>
              <button
                type="button"
                onClick={clearCart}
                className="border border-[#999] bg-[#c0bdb5] px-2 py-0 text-[10px] font-bold text-[#666] hover:bg-[#aaa] dark:border-[#444] dark:bg-[#2d333b] dark:text-[#aaa]"
              >
                F12 {locale === 'zh-CN' ? '清空' : 'Clear'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 bg-[#c8c4bc] dark:bg-[#21262d]">
                  <tr>
                    <th className="w-6 border border-[#bbb] px-1 py-0.5 text-center dark:border-[#333]">{m('cartColNo')}</th>
                    <th className="border border-[#bbb] px-1 py-0.5 text-left dark:border-[#333]">{m('cartColName')}</th>
                    <th className="w-20 border border-[#bbb] px-1 py-0.5 text-center dark:border-[#333]">{m('cartColEmp')}</th>
                    <th className="w-10 border border-[#bbb] px-1 py-0.5 text-center dark:border-[#333]">{m('cartColQty')}</th>
                    <th className="w-16 border border-[#bbb] px-1 py-0.5 text-right dark:border-[#333]">{m('cartColUnit')}</th>
                    <th className="w-16 border border-[#bbb] px-1 py-0.5 text-right dark:border-[#333]">{m('cartColAmt')}</th>
                    <th className="w-12 border border-[#bbb] px-1 py-0.5 text-center dark:border-[#333]">{m('cartColOp')}</th>
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="border border-[#d0ccc4] py-6 text-center text-[#999] dark:border-[#333] dark:text-[#666]">
                        {m('cartEmpty')}
                      </td>
                    </tr>
                  ) : (
                    cart.map((line, idx) => {
                      const lineTotalCents = line.service.priceCents * line.quantity;
                      return (
                        <tr key={line.lineId} className="hover:bg-[#d8d4cc] dark:hover:bg-[#1c2128]">
                          <td className="border border-[#d0ccc4] px-1 py-0.5 text-center tabular-nums text-[#666] dark:border-[#333] dark:text-[#888]">{idx + 1}</td>
                          <td className="border border-[#d0ccc4] px-1 py-0.5 dark:border-[#333]">
                            <span className="block max-w-[12rem] truncate">{locale === 'en' ? line.service.nameEn : line.service.name}</span>
                          </td>
                          <td className="border border-[#d0ccc4] px-1 py-0.5 text-center dark:border-[#333]">
                            {line.servingEmployees.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => setEditingLine(line.lineId)}
                                className="max-w-[5rem] truncate text-[#0066cc] hover:underline dark:text-[#58a6ff]"
                              >
                                {line.servingEmployees.map(e => e.name).join('/')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditingLine(line.lineId)}
                                className="border border-dashed border-[#aaa] px-1 text-[10px] text-[#999] hover:border-[#8b0000] hover:text-[#8b0000] dark:border-[#444] dark:text-[#666]"
                              >
                                {m('cartAssignEmp')}
                              </button>
                            )}
                          </td>
                          <td className="border border-[#d0ccc4] px-1 py-0.5 dark:border-[#333]">
                            <div className="flex items-center justify-center gap-0">
                              <button
                                type="button"
                                onClick={() => setLineQty(line.lineId, line.quantity - 1)}
                                className="w-4 border border-[#bbb] bg-[#d4d0c8] text-center hover:bg-[#c0bdb5] dark:border-[#444] dark:bg-[#2d333b]"
                              >-</button>
                              <span className="w-6 text-center tabular-nums">{line.quantity}</span>
                              <button
                                type="button"
                                onClick={() => setLineQty(line.lineId, line.quantity + 1)}
                                className="w-4 border border-[#bbb] bg-[#d4d0c8] text-center hover:bg-[#c0bdb5] dark:border-[#444] dark:bg-[#2d333b]"
                              >+</button>
                            </div>
                          </td>
                          <td className="border border-[#d0ccc4] px-1 py-0.5 text-right tabular-nums dark:border-[#333]">
                            {formatCents(line.service.priceCents, locale)}
                          </td>
                          <td className="border border-[#d0ccc4] px-1 py-0.5 text-right font-bold tabular-nums dark:border-[#333]">
                            {formatCents(lineTotalCents, locale)}
                          </td>
                          <td className="border border-[#d0ccc4] px-1 py-0.5 text-center dark:border-[#333]">
                            <button
                              type="button"
                              onClick={() => removeLine(line.lineId)}
                              className="text-[#cc0000] hover:underline dark:text-[#f85149]"
                            >
                              {m('cartDel')}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Totals block */}
            {cart.length > 0 && (
              <div className="shrink-0 border-t-2 border-[#999] bg-[#e8e4dc] dark:border-[#444] dark:bg-[#161b22]">
                <table className="ml-auto w-56 border-collapse text-[11px]">
                  <tbody>
                    <TotalRow label={m('cartNet')} value={formatCents(netCents, locale)} />
                    <TotalRow label={m('cartGst')} value={formatCents(gstCents, locale)} />
                    <TotalRow label={m('cartGrandTotal')} value={formatCents(subtotalCents, locale)} bold />
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>

        {/* Right panel: Customer + Payment */}
        <div className="flex w-52 shrink-0 flex-col gap-0 border-l-2 border-[#999] bg-[#e8e4dc] dark:border-[#333] dark:bg-[#161b22] sm:w-56">

          {/* Customer block */}
          <div className="border-b border-[#aaa] dark:border-[#333]">
            <div className="border-b border-[#bbb] bg-[#d4d0c8] px-2 py-1 dark:border-[#333] dark:bg-[#21262d]">
              <span className="font-bold text-[#8b0000] dark:text-[#ff6b6b]">{m('custLabel')}</span>
            </div>
            <div className="p-1.5">
              {customer ? (
                <div className="border border-[#999] bg-white p-1.5 dark:border-[#444] dark:bg-[#0d1117]">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-[#8b0000] dark:text-[#ff6b6b]">{customer.name}</p>
                      {customer.id !== 'walkin' && <p className="tabular-nums text-[10px] text-[#666] dark:text-[#888]">{customer.mobile}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => { setCustomer(null); setCustQuery(''); }}
                      className="text-[10px] text-[#999] hover:text-[#cc0000] dark:hover:text-[#f85149]"
                    >
                      [{m('custClear')}]
                    </button>
                  </div>
                  {customer.id !== 'walkin' && (
                    <div className="mt-1 border-t border-dashed border-[#ccc] pt-1 dark:border-[#333]">
                      <CustomerInfoRow label={m('custBalance')} value={formatCents(customer.balanceCents, locale)} />
                      <CustomerInfoRow label={m('custTimes')} value={`${customer.timesCardBalance}`} />
                      <CustomerInfoRow label={m('custLastVisit')} value={customer.lastVisit || '—'} />
                    </div>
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
                    onBlur={() => setTimeout(() => setCustDropdown(false), 200)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && custResults.length > 0) {
                        setCustomer(custResults[0]!);
                        setCustQuery('');
                        setCustDropdown(false);
                      }
                    }}
                    placeholder={m('custSearch')}
                    className="w-full border border-[#999] bg-white px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-[#8b0000] dark:border-[#444] dark:bg-[#0d1117] dark:text-[#c9d1d9]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCustomer({ id: 'walkin', name: locale === 'zh-CN' ? '散客' : 'Walk-in', mobile: '', balanceCents: 0, timesCardBalance: 0, lastVisit: '', tags: ['newbie'] });
                    }}
                    className="mt-1 w-full border border-[#aaa] bg-[#d4d0c8] py-0.5 text-[10px] font-bold text-[#555] hover:bg-[#c0bdb5] dark:border-[#444] dark:bg-[#2d333b] dark:text-[#aaa]"
                  >
                    [Ins] {m('custWalkin')}
                  </button>
                  {custDropdown && custResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-50 max-h-40 overflow-y-auto border border-[#999] bg-white shadow dark:border-[#444] dark:bg-[#161b22]">
                      {custResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={() => { setCustomer(c); setCustQuery(''); setCustDropdown(false); }}
                          className="flex w-full items-center justify-between px-2 py-1 text-left hover:bg-[#e8e4dc] dark:hover:bg-[#21262d]"
                        >
                          <span className="truncate">{c.name}</span>
                          <span className="shrink-0 tabular-nums text-[10px] text-[#666] dark:text-[#888]">{formatCents(c.balanceCents, locale)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Payment block */}
          <div className="flex flex-1 flex-col">
            <div className="border-b border-[#bbb] bg-[#d4d0c8] px-2 py-1 dark:border-[#333] dark:bg-[#21262d]">
              <span className="font-bold text-[#8b0000] dark:text-[#ff6b6b]">{m('payTitle')}</span>
            </div>
            <div className="flex-1 p-1.5">
              {/* Quick totals */}
              <div className="mb-2 border border-[#bbb] bg-white p-1.5 text-[11px] dark:border-[#444] dark:bg-[#0d1117]">
                <PaySummaryRow label={m('payTotal')} value={formatCents(subtotalCents, locale)} bold />
              </div>
              {/* Pay button */}
              <button
                type="button"
                onClick={openPayment}
                disabled={cart.length === 0}
                className={cn(
                  'w-full border-2 py-2 text-[12px] font-bold tracking-wider transition-colors',
                  cart.length > 0
                    ? 'border-[#8b0000] bg-[#8b0000] text-white hover:bg-[#6d0000] dark:border-[#ff6b6b] dark:bg-[#6b0000]'
                    : 'border-[#bbb] bg-[#d0ccc4] text-[#999] dark:border-[#333] dark:bg-[#1c2128] dark:text-[#555]'
                )}
              >
                F5 {locale === 'zh-CN' ? '收款' : 'Pay'}
                {cart.length > 0 && (
                  <span className="ml-1 text-[11px] opacity-90">
                    {formatCents(subtotalCents, locale)}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Status Bar ────────────────────────────────────────────────────── */}
      <div className="flex shrink-0 items-center justify-between border-t-2 border-[#8b0000] bg-[#d4d0c8] px-2 py-0.5 text-[10px] dark:border-[#6b0000] dark:bg-[#161b22]">
        <span className="truncate text-[#333] dark:text-[#aaa]">
          {statusMsg || m('statusReady')}
        </span>
        <span className="shrink-0 text-[#666] dark:text-[#555]">{m('hkHelp')}</span>
      </div>

      {/* ── Dialogs ───────────────────────────────────────────────────────── */}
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
        cart={lastCartSnapshot}
        payments={lastPayments}
        grandTotalCents={lastTotalCents}
      />
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function TotalRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <tr className={bold ? 'bg-[#d4d0c8] dark:bg-[#21262d]' : ''}>
      <td className={cn('border border-[#c0bdb5] px-2 py-0.5 text-right dark:border-[#333]', bold && 'font-bold')}>{label}</td>
      <td className={cn('border border-[#c0bdb5] px-2 py-0.5 text-right tabular-nums dark:border-[#333]', bold && 'font-bold text-[#8b0000] dark:text-[#ff6b6b]')}>{value}</td>
    </tr>
  );
}

function CustomerInfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-1">
      <span className="shrink-0 text-[10px] text-[#666] dark:text-[#888]">{label}:</span>
      <span className="truncate text-right tabular-nums">{value}</span>
    </div>
  );
}

function PaySummaryRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={bold ? 'font-bold' : 'text-[#666] dark:text-[#888]'}>{label}</span>
      <span className={cn('tabular-nums', bold && 'font-bold text-[#8b0000] dark:text-[#ff6b6b]')}>{value}</span>
    </div>
  );
}

// ── Helper ────────────────────────────────────────────────────────────────────

function generateOrderSn(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9999)).padStart(4, '0');
  return `Z${yyyy}${mm}${dd}${seq}`;
}
