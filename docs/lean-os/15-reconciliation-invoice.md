# Reconciliation and Invoice

Purpose: define automatic reconciliation, mismatch alerts and invoice
preparation.

Core rule: every closed business day should be explainable by the sum of orders,
payments, refunds, card movements, GST and outstanding balances. If the numbers
do not balance, the system must show an exception before finance closes the day
or month.

## 1. Reconciliation Scope

Reconciliation can run by:

- Store.
- Entity.
- Business date.
- Date range.
- Payment method.
- Cashier.
- Member card ledger.
- GST period.

Minimum P0:

- Daily store reconciliation.
- Payment method totals.
- Refund/void exception list.
- Member card top-up/spend movement.
- Unpaid/open bill list.

P1:

- Entity/month reconciliation.
- GST output tax reconciliation.
- Payroll/commission cross-check.
- Invoice preparation.

## 2. Daily Reconciliation Formula

For one store and one business date:

```text
closed_order_total_cents =
  sum(orders.total_cents where status = closed)

posted_payment_total_cents =
  sum(payments.amount_cents where status = posted)

refund_total_cents =
  sum(refunds.amount_cents where status = approved/refunded)

open_balance_due_cents =
  sum(orders.balance_due_cents where status in open/unpaid)

voided_total_cents =
  sum(orders.total_cents where status = voided)
```

Basic closed bill check:

```text
closed_order_total_cents
- posted_payment_total_cents
- unpaid_closed_balance_cents
= 0
```

If not zero, create warning:

```text
ORDER_PAYMENT_MISMATCH
```

Payment method check:

```text
cash_total_cents = sum(payments.amount_cents where method = cash)
paynow_total_cents = sum(payments.amount_cents where method = paynow)
card_total_cents = sum(payments.amount_cents where method = card)
member_card_payment_cents = sum(payments.amount_cents where method = member_card)

posted_payment_total_cents =
  cash_total_cents
  + paynow_total_cents
  + card_total_cents
  + member_card_payment_cents
  + other_payment_total_cents
```

If not equal, create warning:

```text
PAYMENT_METHOD_SPLIT_MISMATCH
```

Settlement check:

```text
expected_net_settlement_cents =
  sum(payment_settlement_items.net_settlement_cents)

expected_processor_fee_cents =
  sum(payment_settlement_items.fee_cents)

gross_non_member_payment_cents =
  sum(payments.amount_cents where method is cash/card/paynow/nets/other)
```

Check:

```text
gross_non_member_payment_cents
- expected_processor_fee_cents
- expected_net_settlement_cents
= 0
```

If not equal, create warning:

```text
PAYMENT_SETTLEMENT_MODEL_MISMATCH
```

T+3/T+N bank matching is a later implementation. For now the POS close should
store expected settlement so finance can later match processor statements.

## 3. Member Card Reconciliation

Member card movement must balance against card transactions.

```text
ending_balance_cents =
  starting_balance_cents
  + topup_cents
  + bonus_cents
  - spend_cents
  - refund_cents
  + adjustment_cents
```

Check:

```text
sum(member_cards.balance_cents at day end)
- calculated_ending_balance_cents
= 0
```

If not zero:

```text
CARD_LEDGER_MISMATCH
```

Value lot check:

```text
ending_face_value_cents =
  starting_face_value_cents
  + issued_face_value_cents
  - redeemed_face_value_cents
  - refunded_face_value_cents
  - expired_face_value_cents
  + adjusted_face_value_cents

ending_net_basis_cents =
  starting_net_basis_cents
  + issued_net_basis_cents
  - redeemed_net_basis_cents
  - refunded_net_basis_cents
  - expired_net_basis_cents
  + adjusted_net_basis_cents
```

If cached member card balance does not match lot/movement totals:

```text
CARD_VALUE_LOT_MISMATCH
```

Rules:

- Card transaction ledger is append-only.
- Balance adjustments require reason and audit.
- Member card payment in `payments` must match corresponding
  `card_transactions` spend rows.

## 4. GST Reconciliation

GST output tax for a period:

```text
gst_output_cents =
  sum(order_items.gst_cents where taxable and order closed)
  - gst_reversed_on_refunds_cents
```

Check:

```text
sum(orders.gst_cents for closed orders)
- sum(order_items.gst_cents for those orders)
= 0
```

If not zero:

```text
GST_LINE_HEADER_MISMATCH
```

Rules:

- Use `orders.business_date` to resolve GST rate.
- Use the entity/store GST config effective on business date.
- Non-GST stores/entities should produce `gst_cents = 0`.
- Stored-value top-up and package treatment must follow the configured card
  kind/tax treatment.

## 5. Commission Reconciliation

Commission entries must reconcile to eligible order items.

```text
eligible_order_item_net_cents =
  sum(order_items.net_cents where commission_eligible = true and order closed)

commission_entry_base_cents =
  sum(commission_entries.base_amount_cents)
```

Mismatch warning:

```text
COMMISSION_BASE_MISMATCH
```

Rules:

- GST excluded from commission base.
- Refund/void reverses or adjusts commission.
- If order item has multiple staff assignments, sum split basis points should
  equal 10000 unless a rule explicitly allows partial assignment.

## 6. Alerts

Reconciliation should generate alerts for:

| Code | Meaning | Owner |
|---|---|---|
| `ORDER_PAYMENT_MISMATCH` | Closed order total does not match posted payments. | Manager/finance |
| `PAYMENT_METHOD_SPLIT_MISMATCH` | Payment method split does not sum to payment total. | Finance |
| `CARD_LEDGER_MISMATCH` | Member card cached balance does not match card ledger. | Finance |
| `CARD_VALUE_LOT_MISMATCH` | Member card balance does not match value lot movements/cost basis. | Finance |
| `GST_LINE_HEADER_MISMATCH` | Order header GST differs from item GST sum. | Finance |
| `PAYMENT_SETTLEMENT_MODEL_MISMATCH` | Gross payment minus expected fee does not equal expected net settlement. | Finance |
| `PROCESSOR_SETTLEMENT_MISMATCH` | Later bank/processor statement does not match expected net settlement. | Finance |
| `COMMISSION_BASE_MISMATCH` | Commission entries do not match eligible order lines. | Payroll/finance |
| `OPEN_BILL_NOT_CLOSED` | Bill left open/unpaid past closing. | Manager |
| `VOID_REFUND_REVIEW` | Voids/refunds need review. | Manager/finance |
| `MISSING_CLOCK_BEFORE_PAYROLL` | Attendance incomplete before payroll. | Manager/payroll |

Alerts should appear on:

- `/dashboard`
- `/reports/revenue/daily`
- `/bills`
- `/reports/audit`
- Future reconciliation page.

## 7. Recommended Tables

Current schema can calculate reconciliation from existing rows. To store runs
and exceptions, add target tables when implementing.

```sql
reconciliation_runs (
  id TEXT PRIMARY KEY,
  entity_id TEXT,
  store_id TEXT,
  business_date TEXT,
  period_start TEXT,
  period_end TEXT,
  status TEXT NOT NULL, -- ok | warning | failed
  total_order_cents INTEGER NOT NULL DEFAULT 0,
  total_payment_cents INTEGER NOT NULL DEFAULT 0,
  total_refund_cents INTEGER NOT NULL DEFAULT 0,
  total_gst_cents INTEGER NOT NULL DEFAULT 0,
  total_card_topup_cents INTEGER NOT NULL DEFAULT 0,
  total_card_spend_cents INTEGER NOT NULL DEFAULT 0,
  total_expected_processor_fee_cents INTEGER NOT NULL DEFAULT 0,
  total_expected_net_settlement_cents INTEGER NOT NULL DEFAULT 0,
  total_value_lot_face_cents INTEGER NOT NULL DEFAULT 0,
  total_value_lot_net_basis_cents INTEGER NOT NULL DEFAULT 0,
  mismatch_cents INTEGER NOT NULL DEFAULT 0,
  summary_json TEXT,
  run_by TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

reconciliation_items (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  check_code TEXT NOT NULL,
  severity TEXT NOT NULL, -- info | warning | critical
  subject_type TEXT,
  subject_id TEXT,
  expected_cents INTEGER,
  actual_cents INTEGER,
  difference_cents INTEGER,
  message TEXT,
  status TEXT NOT NULL, -- open | acknowledged | resolved
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

## 8. Invoice Preparation

Invoice should be prepared from closed bills or customer/monthly statement
data. It should not be typed from scratch if the order already exists.

Invoice sources:

- One closed order -> one invoice.
- Multiple orders for same customer/date range -> statement invoice.
- Corporate customer monthly invoice.
- Refund/credit note from refund rows.

Invoice states:

```text
draft -> issued -> paid -> voided
```

Recommended target tables:

```sql
invoices (
  id TEXT PRIMARY KEY,
  invoice_no TEXT NOT NULL UNIQUE,
  entity_id TEXT NOT NULL,
  store_id TEXT,
  customer_id TEXT,
  invoice_type TEXT NOT NULL, -- order | statement | corporate
  status TEXT NOT NULL, -- draft | issued | paid | voided
  issue_date TEXT NOT NULL,
  due_date TEXT,
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  taxable_amount_cents INTEGER NOT NULL DEFAULT 0,
  gst_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  paid_cents INTEGER NOT NULL DEFAULT 0,
  balance_due_cents INTEGER NOT NULL DEFAULT 0,
  source_json TEXT,
  created_by TEXT,
  issued_by TEXT,
  issued_at TEXT,
  voided_by TEXT,
  voided_at TEXT,
  void_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  source_order_id TEXT,
  source_order_item_id TEXT,
  line_no INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  net_cents INTEGER NOT NULL DEFAULT 0,
  gst_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

Invoice generation rules:

- Draft invoice can be prepared automatically from closed order(s).
- Invoice totals must equal source order totals unless invoice explicitly
  groups multiple orders.
- Issued invoice snapshots legal entity name, GST number, customer, address and
  line items.
- Voiding an invoice requires reason and audit.
- Invoice payment status follows posted payments or statement settlement.
- Credit note/refund should link back to original invoice/order.

## 9. Pages

Existing pages:

- `/dashboard`: show reconciliation warnings.
- `/bills`: show unmatched/open bills.
- `/bills/:sn`: show invoice draft/print/export action.
- `/reports/revenue/daily`: show daily reconciliation block.
- `/reports/gst`: show GST reconciliation.
- `/reports/audit`: show reconciliation/invoice audit.

Target pages:

- `/reports/reconciliation`: daily/monthly reconciliation runs and exceptions.
- `/invoices`: invoice list.
- `/invoices/:id`: invoice detail, issue, print/export, void.
