import type { MockCustomer, MockEmployee, MockServiceItem } from '@/lib/mocks/cashier';

/** One line item in the cart. */
export interface CartLineItem {
  lineId: string;
  service: MockServiceItem;
  quantity: number;
  /** one or two employees per line (50/50 split) — MRRJ-REFERENCE §2.4 */
  servingEmployees: MockEmployee[];
}

/** Payment method variants (MRRJ-REFERENCE §2.4 paymentItem.name — 28 vars normalised to 6). */
export type PaymentMethod = 'card_balance' | 'cash' | 'paynow' | 'visa' | 'times_card' | 'voucher';

export interface PaymentEntry {
  method: PaymentMethod;
  amountCents: number;
}

export type DocumentKind = 'consume' | 'topup' | 'open_card' | 'times_card_sale';

export interface CashierState {
  customer: MockCustomer | null; // null = walk-in
  cart: CartLineItem[];
  documentKind: DocumentKind;
}
