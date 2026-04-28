export interface CashierCustomer {
  id: string;
  name: string;
  mobile: string;
  balanceCents: number;
  timesCardBalance: number;
  lastVisit: string;
  tags: ('champion' | 'loyal' | 'regular' | 'atRisk' | 'newbie' | 'vip')[];
}

export interface CashierServiceItem {
  id: string;
  name: string;
  nameEn: string;
  priceCents: number;
  category: string;
  categoryLabel: string;
  durationMin: number;
  gstMode: 'inclusive' | 'exclusive' | 'exempt';
  commissionEligible: boolean;
}

export interface CashierEmployee {
  id: string;
  name: string;
  role: 'stylist' | 'colourist' | 'therapist' | 'assistant' | 'manager' | 'staff';
  storeId: string;
}

/** One line item in the cart. */
export interface CartLineItem {
  lineId: string;
  service: CashierServiceItem;
  quantity: number;
  /** one or two employees per line (50/50 split) — MRRJ-REFERENCE §2.4 */
  servingEmployees: CashierEmployee[];
}

/** Payment method variants (MRRJ-REFERENCE §2.4 paymentItem.name — 28 vars normalised to 6). */
export type PaymentMethod = 'card_balance' | 'cash' | 'paynow' | 'visa' | 'times_card' | 'voucher';

export interface PaymentEntry {
  method: PaymentMethod;
  amountCents: number;
}

export type DocumentKind = 'consume' | 'topup' | 'open_card' | 'times_card_sale';

export interface CashierState {
  customer: CashierCustomer | null; // null = walk-in
  cart: CartLineItem[];
  documentKind: DocumentKind;
}
