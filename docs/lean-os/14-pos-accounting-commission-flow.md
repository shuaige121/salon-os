# POS Accounting and Commission Flow

Purpose: define what happens when a customer comes in for a haircut/service,
uses POS, pays by cash/card/member card/top-up, and the system calculates GST,
liability, revenue and staff commission.

This is the most important POS rule: a cashier bill is not just a receipt. It
creates accounting, GST, member card ledger, staff performance and commission
snapshots.

## 1. Example Flow: Customer Comes For Haircut

Scenario:

```text
Customer comes in -> consults -> haircut service -> POS bill -> payment
```

Operational steps:

1. Front desk opens `/members` or `/cashier` and finds/creates customer.
2. Front desk selects service: haircut.
3. Front desk selects staff roles:
   - sales staff: who sold/converted the customer.
   - service staff: who performed the haircut.
   - optional assistant staff.
4. POS creates order and order item.
5. POS calculates price, discount, GST and total.
6. Customer pays by cash/card/member card or buys/top-ups a card.
7. Worker API writes order, payment, card ledger and commission entries.
8. Reports and payroll read the snapshots. They do not recalculate from live
   settings after the period is closed.

## 2. Required POS Data Capture

For every service line, POS should capture:

| Field | Purpose |
|---|---|
| `service_id` | Service sold. |
| `description_snapshot` | Name shown on receipt/history. |
| `quantity` | Usually `1`. |
| `unit_price_cents` | Price at time of sale. |
| `discount_cents` | Discount given. |
| `net_cents` | Commission/GST base before GST handling. |
| `gst_cents` | GST for the line. |
| `sales_staff_id` | Person who sold/converted the customer. |
| `service_staff_id` | Person who performed the haircut/service. |
| `assistant_staff_id` | Optional helper. |
| `commission_eligible` | Whether line can generate commission. |

Current schema has `order_items.staff_id`, which is enough only for a simple
"one service staff per line" MVP. To support separate sales and handwork
commission properly, add a future assignment table.

Recommended future table:

```sql
order_item_staff_assignments (
  id TEXT PRIMARY KEY,
  order_item_id TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  assignment_role TEXT NOT NULL, -- sales | service | assistant
  split_bps INTEGER NOT NULL DEFAULT 10000,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

The commission engine then creates one or more `commission_entries` from those
assignments.

## 3. Service Revenue vs Member Card Top-Up

There are two very different things in POS:

### A. Haircut/service sold now

This is revenue when the service is supplied.

POS line:

```text
item_type = service
service_id = haircut
net_cents = service price - discount
gst_cents = based on store/entity GST config
```

Accounting meaning:

- Revenue is recognized for service.
- GST is output tax if GST applies.
- Commission can be generated for sales staff and service staff.

### B. Customer top-ups stored-value member card

This is usually liability first, not service revenue, if it is a stored-value
card that can be used for different goods/services later.

POS line:

```text
item_type = card_topup
card_id = member card
amount_cents = top-up amount
bonus_amount_cents = optional bonus
```

Accounting meaning:

- Cash/bank increases.
- Member card liability increases.
- Usually no service revenue yet.
- Usually no service GST yet if it is treated as a multi-redemption voucher /
  stored-value card and redemption can be tracked.
- GST/revenue happens when the card is redeemed for actual service/product.

### C. Customer buys a fixed package/times card

If the card/package entitles the customer to specified goods or services, treat
it differently from generic stored value.

Example:

```text
Buy 8 haircut sessions package.
```

Accounting meaning:

- This is closer to a specific product/service voucher/package.
- GST may be accounted for when package is sold.
- No GST again when the package session is later redeemed.

The system must distinguish card type:

| Card kind | Example | Revenue/GST timing |
|---|---|---|
| `stored_value` | Top up $500 balance, can use on many services/products. | Liability now; revenue/GST on redemption. |
| `bonus_value` | Top up $500 get $50 bonus. | Paid value liability plus bonus liability/marketing cost policy; GST on redemption. |
| `specific_package` | 8 haircut sessions. | Usually revenue/GST at sale if it is a specified service voucher/package. |
| `discount_voucher` | Pay for voucher that gives discount later. | GST on voucher sale; later GST on discounted service price. |

## 4. GST Decision Tree

For each POS line:

```text
if store/entity is not GST registered for business_date:
  gst_cents = 0
else if item is exempt/non-GST:
  gst_cents = 0
else if line is stored-value top-up and redemption is tracked:
  gst_cents = 0 at top-up
  GST applies later when redeemed for taxable service/product
else if line is specified service package/product voucher:
  GST applies at package/voucher sale
  no GST again on later redemption
else if service/product sold now:
  GST applies now using GST mode and rate effective on business_date
```

For Singapore rate:

```text
2023-01-01..2023-12-31 = 8% = 800 bps
2024-01-01..open       = 9% = 900 bps
```

Use `orders.business_date`, not today's date, when showing historical orders.

## 5. Commission Decision Tree

For each service/product line:

```text
commission_base_cents =
  order_item.net_cents
  - non_commission_discount_cents
  - refunded_amount_cents
```

Then apply role-specific rules:

```text
sales_commission = rule(sales_staff, assignment_role=sales, base)
service_commission = rule(service_staff, assignment_role=service, base)
assistant_commission = rule(assistant_staff, assignment_role=assistant, base)
```

Example:

```text
Haircut line net = $80.00
Sales staff rate = 5%
Service staff rate = 20%

sales_commission = 8000 * 500 / 10000 = 400 cents
service_commission = 8000 * 2000 / 10000 = 1600 cents
```

Rules:

- GST is excluded from commission base.
- Member card top-up is not service commission unless a separate sales rule says
  top-up sales commission is allowed.
- Refund/void reverses or adjusts commission.
- Closed payroll locks commission entries.

## 6. Payment Decision Tree

Payment method does not by itself decide revenue. The item type decides revenue
and liability.

Payment method does decide expected cash settlement:

```text
cash/paynow gross payment -> usually near 100% received
Visa/local card -> gross payment - MDR/fee
international card -> gross payment - higher MDR/fee
member card -> no new cash; consumes existing customer value lot
```

Every payment must keep a settlement snapshot: gross paid, fee/MDR rule,
expected fee, expected net settlement and future settlement reference when
available. See [17-pos-money-ledger.md](./17-pos-money-ledger.md).

Examples:

| Customer action | POS item | Payment method | Revenue now? | Liability? | GST timing |
|---|---|---|---|---|---|
| Pays cash for haircut | `service` | cash | yes | no | service time |
| Uses member card for haircut | `service` | member card | yes | card liability decreases | service time |
| Tops up member card | `card_topup` | cash/card/PayNow | no, if stored value | liability increases | redemption time if MRV/stored value |
| Buys 8 haircut package | `package` / `card_sale` | cash/card/PayNow | depends on package treatment | package liability/session liability | sale time if specified service voucher |
| Buys discount voucher | `manual` / voucher | cash/card/PayNow | voucher sale revenue | no service liability | voucher sale and later discounted service price |

## 7. Original Value and Refund Cost Basis

Salon member cards and packages must preserve original buy-in cost basis.

Example:

```text
Customer pays $100 by Visa.
Visa MDR makes actual settlement $98.
Promotion gives $150 member balance.
Customer later uses that $150 to buy 10 package units.
```

The package lot inherits the original cost basis:

```text
original face value = $150
original net cash received = $98
package units = 10
unit cash basis = $9.80
```

If the customer consumes 5 units and refunds the remaining 5:

```text
refund on net-settled basis = 5 * $9.80 = $49.00
```

Required audit chain:

```text
payment -> settlement snapshot -> value lot -> package conversion
-> package redemption -> refund/expiry
```

This is why top-up, bonus, package and refund cannot be represented only by a
single current `member_cards.balance_cents` number. The balance is a cache; the
source lots are the accounting truth.

## 8. GST and Historical Store Changes

GST rules must be versioned by business date and snapshotted at line/lot level.
Do not use today's store GST flag to reinterpret old balances.

Cases that must be distinguishable:

- Old non-GST store balance.
- New balance after store/entity becomes GST registered.
- Stored-value card where GST is deferred to redemption.
- Specified package where GST is accounted for at sale.
- Package redemption that must not charge GST twice.

LLM-assisted setup can suggest classifications, but the final runtime decision
must be a stored rule version and value-lot snapshot.

## 9. Worker/API Responsibilities

When POS closes bill, Worker should:

1. Validate user permission and store access.
2. Load store/entity tax and pricing config effective on business date.
3. Validate member card balance if used.
4. Calculate order item totals.
5. Calculate GST by line.
6. Create/update `orders`.
7. Create `order_items`.
8. Create `payments`.
9. Snapshot expected payment settlement fee/net received.
10. Create `card_transactions` for top-up/spend/refund.
11. Create or consume customer value lots.
12. Create `commission_entries`.
13. Write `audit_logs`.
14. Return final immutable bill snapshot.

Worker must not trust frontend totals blindly. Frontend can preview; Worker is
the source of truth for close bill.

## 10. Pages Involved

| Step | Page | Purpose |
|---|---|---|
| Customer lookup | `/members`, `/members/:id` | Find customer, balance, history, notes. |
| POS bill | `/cashier` | Add service/product/card top-up/package, assign staff, collect payment. |
| Discount | `/cashier/new/apply-discount`, `/approvals` | Discount reason and approval. |
| Bill review | `/bills/:sn` | Receipt, refund, void, commission preview, audit. |
| Staff commission | `/reports/staff/commission` | Commission by staff/order/period. |
| Payroll | `/reports/staff/payroll`, target `/payroll` | Pull commission into payroll. |
| GST | `/reports/gst`, `/reports/gst/f5` | Output tax reports. |
| Audit | `/reports/audit` | Review money and rule changes. |
| Reconciliation | target `/reports/reconciliation` | Compare orders, payments, settlement, card lots, GST and refunds. |

## 11. Official GST References

Use IRAS rules as the reference for Singapore GST:

- Current GST rate and historical rates:
  https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/basics-of-gst/current-gst-rates
- When to charge GST:
  https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/charging-gst-%28output-tax%29/when-to-charge-goods-and-services-tax-%28gst%29
- Vouchers and multi-redemption vouchers:
  https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/charging-gst-%28output-tax%29/common-scenarios---do-i-charge-gst/vouchers
