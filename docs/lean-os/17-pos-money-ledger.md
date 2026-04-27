# POS Money Ledger and Value Lots

Purpose: every dollar in POS must be explainable from original customer payment
to revenue, liability, GST, commission, settlement, refund and audit.

This document covers the hard part of salon accounting: stored value,
buy-and-get promotions, packages, discounts, mixed payments, MDR/card fees and
refunds after partial consumption.

## 1. Backlog: Appointment Branches

Appointment branches should be reserved in API contracts, but are not part of
this implementation round.

Reserve future fields/endpoints for:

- Deposit/payment before appointment.
- Customer reschedule.
- Customer late arrival.
- Customer early arrival.
- No-show policy.
- Staff unavailable after appointment confirmed.
- Service changed before arrival.
- Multi-customer or group booking.
- Waitlist.
- Reminder delivery failure.
- Reminder reply through WhatsApp/SMS/customer portal.

Current round rule: appointment can still create/check-in/cancel/no-show/complete,
but complex money logic belongs to POS order close, not appointment booking.

## 2. Core Principle

There are three different values. They must not be mixed:

```text
face_value_cents      = what the customer can spend or redeem
gross_paid_cents      = what the customer paid before payment processor fees
net_received_cents    = what the business actually receives after MDR/fees
```

Example:

```text
Customer pays $100 by Visa
Visa MDR/fee = 2%
Business receives $98
Promotion gives $150 member balance
```

The system must store all three:

```text
face_value_cents = 15000
gross_paid_cents = 10000
payment_fee_cents = 200
net_received_cents = 9800
cash_basis_ratio_bps = round(9800 * 10000 / 15000) = 6533
```

The face value is what the customer sees. The cash basis is what the owner uses
to calculate true refund exposure, margin and ROI.

## 3. Value Lots

Every top-up, bonus, card sale or package sale creates one or more value lots.

A value lot is an append-only source of customer value:

```text
value_lot
  original_order_id
  original_payment_id
  source_lot_id
  card_id
  lot_type                 stored_value | bonus_value | package_units | legacy_balance
  face_value_cents
  gross_paid_cents
  net_received_cents
  payment_fee_cents
  total_units
  remaining_face_value_cents
  remaining_net_basis_cents
  remaining_units
  gst_treatment
  refund_basis
  created_at
```

Use FIFO by default when spending value, unless a card type explicitly requires
another order.

## 4. Payment Settlement

Payment method affects cash received, not revenue timing.

Current fields already support `payment_methods.fee_bps`. The full settlement
model should snapshot expected and actual settlement:

```text
payment_gross_cents = payments.amount_cents
payment_fee_cents =
  round_half_up(payment_gross_cents * fee_bps / 10000)
  + fixed_fee_cents

net_received_cents = payment_gross_cents - payment_fee_cents
expected_settlement_at = paid_at + settlement_delay_days
```

Examples:

| Method | Gross paid | Fee/MDR | Net received | Timing |
|---|---:|---:|---:|---|
| Cash | 100.00 | 0.00 | 100.00 | immediate |
| PayNow | 100.00 | configurable | configurable | usually fast |
| Visa/local card | 100.00 | 2.00 | 98.00 | T+N |
| International card | 100.00 | higher MDR | lower net | T+N |
| Member card | 100.00 | 0.00 cash now | reduces liability | no new cash |

T+3/T+N matching can be implemented later, but the POS close snapshot should
already store the expected fee/net model so reconciliation has a target.

## 5. Stored Value: Buy 100 Get 50

Scenario:

```text
Customer pays $100 by Visa
Actual settlement = $98
Customer receives $150 stored value
```

Create value lots:

```text
lot A:
  lot_type = stored_value
  face_value_cents = 10000
  gross_paid_cents = 10000
  net_received_cents = 9800

lot B:
  lot_type = bonus_value
  face_value_cents = 5000
  gross_paid_cents = 0
  net_received_cents = 0
```

For owner economics, the combined customer balance has:

```text
total_face_value_cents = 15000
total_net_basis_cents = 9800
effective_net_basis_per_face_cent = 9800 / 15000
```

If refund policy uses net-settled basis:

```text
refund_cash_basis_cents = unused_face_value_cents * 9800 / 15000
```

If refund policy uses customer-gross-paid basis:

```text
refund_cash_basis_cents = unused_face_value_cents * 10000 / 15000
```

Salon OS default planning model should support both, but owner requested
`net_settled` as the default for true cash exposure.

## 6. Converting Stored Value Into Package Units

Scenario:

```text
Customer has $150 balance from the previous lot
Customer uses $150 balance to buy package: buy 5 get 5
Package has 10 service units
```

The package creates a new package lot that inherits cost basis from the source
stored-value lots:

```text
source face consumed = 15000
source net basis consumed = 9800
package total_units = 10
unit_face_value_cents = 15000 / 10 = 1500
unit_net_basis_cents = 9800 / 10 = 980
```

If customer consumes 5 sessions and refunds remaining 5:

```text
remaining_units = 5
refund_cash_basis_cents = 5 * 980 = 4900
```

This is the user's example: each remaining package unit refunds at `$9.80`
because the original real cash received was `$98` spread across 10 units.

Important: package conversion must create a link:

```text
source stored-value lot -> package lot -> package redemption -> refund
```

Without this link, refunds, revenue, GST and commission cannot be audited.

## 7. Discounts and Percentages

Discounts must keep source and approval snapshots.

Line example:

```text
list_price_cents = 12000
manual_discount_bps = 2000
discount_cents = 2400
net_cents = 9600
```

Required snapshots:

- Price source: service/product/card type, store override, manual override.
- Discount source: coupon/gift/manual/package entitlement.
- Approval source: threshold, approver, reason, audit id.
- Commission policy: whether discount reduces commission base.
- GST base: discounted taxable amount unless configured otherwise by tax rule.

Discount is not payment. It reduces revenue/price; payment tells how the reduced
amount was paid.

## 8. GST Treatment Per Lot

GST cannot be decided by a live store flag alone. It must be versioned and
snapshotted by business date, item type and value lot treatment.

Each value lot should snapshot:

```text
origin_business_date
origin_entity_id
origin_store_id
origin_gst_registered
origin_gst_rate_bps
gst_treatment =
  non_gst_legacy
  stored_value_defer_to_redemption
  specified_package_taxed_at_sale
  taxed_at_redemption
  exempt
```

Examples:

- Store was not GST registered when old balance was created. The lot must keep
  that original treatment instead of using only today's store flag.
- Store later becomes GST registered. New top-ups/packages use new GST version.
- Stored-value cards can be treated differently from specified service packages.
- If package GST was accounted for at sale, later redemption must not charge GST
  again for that same package value.

LLM-assisted setup is allowed only as a helper for creating suggested rules.
The final GST decision must be stored as versioned config and lot snapshots.
Runtime POS must not ask an LLM to decide tax treatment for a bill.

## 9. Refund Rules

Refund must allocate back to original lots.

Refund input:

```text
refund_subject = order | order_item | card_lot | package_units
refund_quantity = amount or units
refund_basis = net_settled | gross_paid | face_value | manual
reason required
approval required above threshold
```

Refund output:

- `refunds` row.
- Negative payment or payment reversal when cash goes out.
- Card lot movement if refund goes to member balance.
- Package unit reversal if package sessions are restored/refunded.
- Commission reversal/adjustment.
- GST reversal if the original GST treatment requires it.
- Audit log with old/new snapshots.

Never delete the original order, payment, card transaction or value lot.

## 10. Minimum Close Bill Algorithm

When POS closes a bill:

1. Load store/entity GST, payment, discount and card rules effective on
   `orders.business_date`.
2. Recalculate all order item prices, discounts, GST and totals on Worker.
3. Split payments by method.
4. For each payment, snapshot expected fee/net settlement.
5. For member-card spend, allocate FIFO from value lots and snapshot consumed
   face/cash basis.
6. For top-up/package sale, create new value lot(s).
7. For package conversion, consume source lots and create package lot with
   inherited cost basis.
8. Generate accounting lines: revenue, GST, liability, payment clearing,
   processor fee target, commission base.
9. Generate commission entries from closed order item snapshots.
10. Write audit records.

## 11. Target Tables

Recommended target tables when implementing the full ledger:

```sql
payment_settlement_items (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL,
  payment_method_id TEXT NOT NULL,
  processor TEXT,
  gross_cents INTEGER NOT NULL,
  fee_bps INTEGER NOT NULL DEFAULT 0,
  fixed_fee_cents INTEGER NOT NULL DEFAULT 0,
  fee_cents INTEGER NOT NULL DEFAULT 0,
  net_settlement_cents INTEGER NOT NULL,
  expected_settlement_at TEXT,
  actual_settlement_at TEXT,
  settlement_ref TEXT,
  status TEXT NOT NULL, -- expected | settled | mismatch | waived
  calc_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

customer_value_lots (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  source_order_id TEXT,
  source_order_item_id TEXT,
  source_payment_id TEXT,
  source_lot_id TEXT,
  lot_type TEXT NOT NULL, -- stored_value | bonus_value | package_units | legacy_balance
  face_value_cents INTEGER NOT NULL DEFAULT 0,
  gross_paid_cents INTEGER NOT NULL DEFAULT 0,
  net_received_cents INTEGER NOT NULL DEFAULT 0,
  payment_fee_cents INTEGER NOT NULL DEFAULT 0,
  total_units INTEGER NOT NULL DEFAULT 0,
  remaining_face_value_cents INTEGER NOT NULL DEFAULT 0,
  remaining_net_basis_cents INTEGER NOT NULL DEFAULT 0,
  remaining_units INTEGER NOT NULL DEFAULT 0,
  gst_treatment TEXT NOT NULL,
  refund_basis TEXT NOT NULL DEFAULT 'net_settled',
  origin_business_date TEXT NOT NULL,
  origin_gst_rate_bps INTEGER NOT NULL DEFAULT 0,
  calc_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

customer_value_movements (
  id TEXT PRIMARY KEY,
  lot_id TEXT NOT NULL,
  movement_type TEXT NOT NULL, -- issue | bonus | redeem | convert | refund | expire | adjust
  order_id TEXT,
  order_item_id TEXT,
  refund_id TEXT,
  face_value_cents INTEGER NOT NULL DEFAULT 0,
  net_basis_cents INTEGER NOT NULL DEFAULT 0,
  units INTEGER NOT NULL DEFAULT 0,
  balance_face_after_cents INTEGER NOT NULL DEFAULT 0,
  balance_net_after_cents INTEGER NOT NULL DEFAULT 0,
  units_after INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
```

These tables do not replace `payments`, `card_transactions`, `orders` or
`refunds`; they explain the economic source of customer value.

## 12. Reports That Must Read This Ledger

- `/cashier`: preview customer value allocation and package unit cost.
- `/bills/:sn`: show original payment source, fee/net received, value lot
  allocation and refund basis.
- `/members/:id`: show balance by lot, bonus, package units and expiry.
- `/reports/revenue/topup`: show top-up face value, gross paid, net received and
  liability.
- `/reports/customers/balance`: show liability face value and cash-basis
  exposure.
- `/reports/gst`: read GST treatment snapshots, not today's store config.
- `/reports/reconciliation`: match orders, payments, settlement items, card lots
  and refunds.

## 13. References

Use official IRAS GST guidance for statutory configuration:

- Current GST rates:
  https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/basics-of-gst/current-gst-rates
- When to charge GST:
  https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/charging-gst-%28output-tax%29/when-to-charge-goods-and-services-tax-%28gst%29
- Vouchers and multi-redemption vouchers:
  https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/charging-gst-%28output-tax%29/common-scenarios---do-i-charge-gst/vouchers
