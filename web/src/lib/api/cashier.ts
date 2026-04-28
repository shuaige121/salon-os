import { apiFetch, apiGet } from './client';
import type {
  CashierCustomer,
  CashierEmployee,
  CashierServiceItem,
  CartLineItem,
  PaymentEntry,
  PaymentMethod
} from '@/lib/cashier/types';

type CatalogServiceRow = {
  id: string;
  name: string;
  name_en?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  duration_minutes: number;
  base_price_cents: number;
  gst_mode: 'inclusive' | 'exclusive' | 'exempt';
  commission_eligible: number;
  is_active: number;
};

type CatalogPaymentMethodRow = {
  id: string;
  name: string;
  method_type: string;
  is_active: number;
};

type CatalogResponse = {
  ok: true;
  services: CatalogServiceRow[];
  payment_methods?: CatalogPaymentMethodRow[];
};

type CustomersResponse = {
  ok: true;
  customers: Array<{
    id: string;
    display_name: string;
    phone_e164: string | null;
    card_balance_cents?: number | null;
    updated_at?: string | null;
  }>;
};

type StaffResponse = {
  ok: true;
  staff: Array<{
    id: string;
    preferred_name: string;
    primary_store_id: string | null;
    status: string;
  }>;
};

type OrderResponse = {
  ok: true;
  order: {
    id: string;
    order_no: string;
    status: string;
    total_cents: number;
    balance_due_cents: number;
    closed_at?: string | null;
  };
};

export interface CashierBootData {
  services: CashierServiceItem[];
  employees: CashierEmployee[];
  paymentMethods: CatalogPaymentMethodRow[];
}

function normalizeRole(_row: StaffResponse['staff'][number]): CashierEmployee['role'] {
  return 'staff';
}

export async function getCashierBootData(): Promise<CashierBootData> {
  const [catalog, staff] = await Promise.all([
    apiGet<CatalogResponse>('/api/catalog'),
    apiGet<StaffResponse>('/api/pos/staff')
  ]);

  return {
    services: catalog.services
      .filter((s) => Number(s.is_active ?? 1) === 1)
      .map((s) => ({
        id: s.id,
        name: s.name,
        nameEn: s.name_en ?? s.name,
        priceCents: Number(s.base_price_cents ?? 0),
        category: s.category_id ?? 'other',
        categoryLabel: s.category_name ?? s.category_id ?? 'Other',
        durationMin: Number(s.duration_minutes ?? 60),
        gstMode: s.gst_mode ?? 'inclusive',
        commissionEligible: Number(s.commission_eligible ?? 1) === 1
      })),
    employees: staff.staff
      .filter((e) => e.status === 'active')
      .map((e) => ({
        id: e.id,
        name: e.preferred_name,
        role: normalizeRole(e),
        storeId: e.primary_store_id ?? ''
      })),
    paymentMethods: (catalog.payment_methods ?? []).filter((p) => Number(p.is_active ?? 1) === 1)
  };
}

export async function searchCashierCustomers(q: string): Promise<CashierCustomer[]> {
  if (!q.trim()) return [];
  const data = await apiGet<CustomersResponse>('/api/customers', { params: { q } });
  return data.customers.map((c) => ({
    id: c.id,
    name: c.display_name,
    mobile: c.phone_e164 ?? '',
    balanceCents: Number(c.card_balance_cents ?? 0),
    timesCardBalance: 0,
    lastVisit: c.updated_at?.slice(0, 10) ?? '',
    tags: []
  }));
}

function paymentMethodId(method: PaymentMethod, available: CatalogPaymentMethodRow[]): string {
  const byType: Partial<Record<PaymentMethod, string[]>> = {
    cash: ['cash'],
    paynow: ['paynow'],
    visa: ['credit_card', 'debit_card', 'nets'],
    card_balance: ['member_card'],
    times_card: ['member_card'],
    voucher: ['voucher']
  };
  const match = available.find((p) => byType[method]?.includes(p.method_type));
  if (match) return match.id;

  const fallback: Partial<Record<PaymentMethod, string>> = {
    cash: 'pay_cash',
    paynow: 'pay_paynow',
    visa: 'pay_nets',
    card_balance: 'pay_member_card',
    times_card: 'pay_member_card'
  };
  const id = fallback[method];
  if (!id) throw new Error(`PAYMENT_METHOD_NOT_CONFIGURED:${method}`);
  return id;
}

export async function createPaidPosOrder(input: {
  customer: CashierCustomer | null;
  cart: CartLineItem[];
  payments: PaymentEntry[];
  paymentMethods: CatalogPaymentMethodRow[];
}): Promise<OrderResponse['order']> {
  const order = await apiFetch<OrderResponse>('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customer_id: input.customer?.id === 'walkin' ? null : input.customer?.id ?? null,
      business_date: new Date().toISOString().slice(0, 10),
      items: input.cart.map((line) => ({
        item_type: 'service',
        service_id: line.service.id,
        description_snapshot: line.service.name,
        staff_id: line.servingEmployees[0]?.id ?? null,
        quantity: line.quantity,
        unit_price_cents: line.service.priceCents,
        discount_cents: 0,
        gst_mode: line.service.gstMode,
        commission_eligible: line.service.commissionEligible
      }))
    })
  });

  for (const payment of input.payments) {
    await apiFetch<OrderResponse>(`/api/orders/${encodeURIComponent(order.order.id)}/payments`, {
      method: 'POST',
      body: JSON.stringify({
        payment_method_id: paymentMethodId(payment.method, input.paymentMethods),
        amount_cents: payment.amountCents
      })
    });
  }

  const closed = await apiFetch<OrderResponse>(`/api/orders/${encodeURIComponent(order.order.id)}/close`, {
    method: 'POST'
  });
  return closed.order;
}
