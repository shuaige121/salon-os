# Formula Spec

All formulas operate in integer cents unless stated otherwise.

## 1. Money and Rounding

- Store SGD as cents: `$12.34 -> 1234`.
- Percentage rates use basis points: `8.5% -> 850`.
- `percent(amount_cents, bps) = round_half_up(amount_cents * bps / 10000)`.
- Line totals round at line level. Order totals sum rounded lines.
- Payroll statutory rounding follows the statutory rule, not the generic money rule.

## 2. Appointment

### Service duration

`appointment_service.end_at = appointment_service.start_at + duration_minutes`

If multiple services are booked sequentially:

`appointment.end_at = max(appointment_services.end_at)`

### Staff conflict

A staff member conflicts when:

`new_start < existing_end AND new_end > existing_start`

Check against:

- non-cancelled `appointment_services` for the same `staff_id`;
- `staff_time_blocks`;
- unpublished or missing `staff_shifts` if strict shift mode is enabled.

Managers can override conflicts. Override requires `reason` and writes `audit_logs`.

## 3. POS and Orders

### Order item

```text
gross_cents = quantity * unit_price_cents
net_cents = gross_cents - discount_cents
gst_cents = gst(net_cents, gst_mode, gst_rate_bps)
line_total_cents = net_cents + gst_cents when gst_mode = exclusive
line_total_cents = net_cents when gst_mode = inclusive or exempt
```

### Order header

```text
subtotal_cents = sum(order_items.gross_cents)
item_discount_cents = sum(order_items.discount_cents)
taxable_amount_cents = sum(order_items.net_cents where gst applies)
gst_cents = sum(order_items.gst_cents)
total_cents = sum(order_items.line_total_cents) - order_discount_cents
paid_cents = sum(payments.amount_cents where status = posted)
balance_due_cents = total_cents - paid_cents
```

### GST

Rules:

- If entity is not GST registered: `gst_cents = 0`.
- If item is GST exempt: `gst_cents = 0`.
- Exclusive GST: `gst_cents = round_half_up(net_cents * gst_rate_bps / 10000)`.
- Inclusive GST: `gst_cents = net_cents - round_half_up(net_cents * 10000 / (10000 + gst_rate_bps))`.

The GST rate must come from `settings` or `payroll_rule_versions` style versioned config with `effective_from`.

### Payment settlement

Payment method affects cash settlement, not revenue timing.

```text
payment_fee_cents =
  round_half_up(payment_gross_cents * fee_bps / 10000)
  + fixed_fee_cents

net_received_cents =
  payment_gross_cents - payment_fee_cents
```

Cash usually has `fee_bps = 0`. Visa, international cards and other processors
use method-specific MDR/fee rules. T+N settlement matching can be implemented
later, but the expected fee/net amount must be snapshotted when the payment is
posted.

## 4. Member Card Balance

Card ledger is append-only.

```text
balance_after_cents =
  previous_balance_cents
  + topup_cents
  + bonus_cents
  - spend_cents
  - refund_cents
  + adjustment_cents
```

`member_cards.balance_cents` is a cached latest balance from the last posted
`card_transactions.balance_after_cents`.

No payment or adjustment can make balance negative unless `settings.allow_negative_card_balance = true`.

### Value lot cost basis

Every top-up, bonus, card sale or package conversion creates value lots so the
system can trace the original cash basis of each remaining balance/unit.

```text
face_value_cents = customer-visible balance or package value
gross_paid_cents = customer payment before MDR/processor fee
net_received_cents = actual expected settlement after fee

cash_basis_ratio_bps =
  round_half_up(net_received_cents * 10000 / face_value_cents)
```

When spending or refunding value, allocate from source lots by FIFO unless the
card type specifies another rule.

```text
redeemed_net_basis_cents =
  round_half_up(redeemed_face_value_cents * cash_basis_ratio_bps / 10000)

remaining_net_basis_cents =
  previous_remaining_net_basis_cents - redeemed_net_basis_cents
```

Package conversion inherits cost basis from the value lots used to buy it:

```text
package_unit_net_basis_cents =
  inherited_net_basis_cents / total_package_units

package_refund_cents =
  unused_units * package_unit_net_basis_cents
```

Example:

```text
Pay $100 by Visa, net settlement $98, receive $150 balance.
Use $150 balance to buy 10 package units.
Unit cash basis = $98 / 10 = $9.80.
If 5 units remain, net-settled refund basis = 5 * $9.80 = $49.00.
```

Refund basis must be configurable per card/package rule:

- `net_settled`: refund based on actual cash received after MDR.
- `gross_paid`: refund based on customer paid amount before MDR.
- `face_value`: refund based on visible remaining value.
- `manual`: manager enters amount with reason and audit.

## 5. Attendance

### Daily minutes

```text
scheduled_minutes = shift.end_at - shift.start_at - shift.break_minutes
worked_minutes = clocked_out_at - clocked_in_at - actual_break_minutes
late_minutes = max(0, first_clock_in_at - shift.start_at - grace_late_minutes)
early_leave_minutes = max(0, shift.end_at - last_clock_out_at - grace_early_leave_minutes)
ot_minutes = max(0, worked_minutes - scheduled_minutes - ot_grace_minutes)
unpaid_minutes = approved_unpaid_leave_minutes + missing_clock_penalty_minutes
```

If clock-out is missing:

- Day status becomes `incomplete`.
- Payroll cannot lock until manager fixes or approves a fallback.

### Attendance pay

Monthly salaried staff:

```text
base_pay_cents = basic_salary_cents
absence_deduction_cents = daily_salary_cents * unpaid_absence_days
lateness_deduction_cents = minute_rate_cents * deductible_late_minutes
```

Salon OS default policy:

```text
lateness_deduction_cents = min(deductible_late_minutes * 100, 6000)
```

This is `$1/min`, capped at `$60` per payroll month. Absence is pro-rated from
base salary. Early leave, unpaid leave, and missing-clock penalties should not
be applied blindly: incomplete or red-flagged days require manager review before
the payroll run can be locked.

Hourly staff:

```text
hourly_pay_cents = worked_minutes * hourly_rate_cents / 60
```

Overtime:

```text
ot_pay_cents = ot_minutes * base_minute_rate_cents * ot_multiplier_bps / 10000
```

## 6. Commission

Commission must be calculated into `commission_entries`; payroll reads the
snapshot and does not recalculate closed order history.

### Commission base

```text
commission_base_cents =
  order_item.net_cents
  - non_commission_discount_cents
  - refunded_amount_cents
```

Default exclusions:

- GST;
- member card top-up unless explicitly enabled;
- voided/refunded lines;
- manual adjustment lines unless marked commission eligible.

### Rule types

Percent:

```text
commission_cents = percent(commission_base_cents, rate_bps)
```

Fixed:

```text
commission_cents = fixed_amount_cents * quantity
```

Tiered:

```text
commission_cents = percent(amount_in_tier_1, rate_1_bps)
                 + percent(amount_in_tier_2, rate_2_bps)
                 + ...
```

Split staff:

```text
staff_commission_cents = total_line_commission_cents * split_bps / 10000
```

Commission becomes payrollable when:

- order is `closed`;
- payment is fully posted or rule allows unpaid commission;
- refund window has passed or manager approves early payout.

## 7. Payroll

### Payslip gross and net

```text
gross_pay_cents =
  basic_pay_cents
  + hourly_pay_cents
  + ot_pay_cents
  + commission_cents
  + allowance_cents
  + bonus_cents
  - deduction_cents

net_pay_cents =
  gross_pay_cents
  - employee_cpf_cents
  - other_employee_deductions_cents

company_cost_cents =
  gross_pay_cents
  + employer_cpf_cents
  + sdl_cents
  + foreign_worker_levy_cents
```

Important: foreign worker levy is company cost. It must never reduce employee
net pay.

### Boss actual staff cost

`company_cost_cents` is the statutory payroll cost attached to the payslip.
Boss-facing ROI and P&L should use a separate internal cost number so staff net
pay is never mixed with management allocation logic.

```text
quota_credit_cents =
  quota_generated_units_bps * quota_credit_unit_cents / 10000

quota_consumption_cost_cents =
  quota_consumed_units_bps * quota_credit_unit_cents / 10000

actual_staff_cost_cents =
  company_cost_cents
  + employer_benefit_cents
  + insurance_cents
  + housing_transport_cents
  + training_cost_cents
  + admin_overhead_cents
  + quota_consumption_cost_cents
  - quota_credit_cents
```

Configurable example for management testing:

- `local_cost_employer_cpf_bps = 1700` is the default owner planning rate for
  Singapore Citizen/PR staff aged 55 and below. Statutory CPF still comes from
  the official CPF rule version by age and PR year.
- `quota_credit_unit_cents = 69200`.
- Local staff who generate one internal quota unit get
  `quota_generated_units_bps = 10000`, so boss cost subtracts `$692`.
- WP/SP staff who consume local quota get `quota_consumed_units_bps` set by the
  required headcount ratio; if one staff needs two quota units, add
  `2 * $692` to `actual_staff_cost_cents`.

This is an internal allocation model for owner reporting only. It is not a
statutory CPF, SDL or levy payable formula.

### Payroll lock

When `payroll_runs.status = locked`:

- `payroll_items` cannot be changed directly.
- Source `attendance_days` and `commission_entries` used by the run are locked.
- Corrections must be a new `payroll_adjustments` row in a later run.

## 8. CPF

CPF applies to Singapore Citizens and Singapore PRs working in Singapore and
earning more than the CPF threshold. Foreigners who are not SC/PR are exempt.

Inputs:

- `cpf_status`;
- age at contribution month;
- ordinary wage (`OW`);
- additional wage (`AW`);
- rule version effective date.

Core formula:

```text
total_cpf_cents = statutory_rate_formula(OW, AW, age_band, cpf_status)
employee_cpf_cents = statutory_employee_formula(OW, AW, age_band, cpf_status)
employer_cpf_cents = total_cpf_cents - employee_cpf_cents
```

2026 full-rate summary for monthly wages above $750:

| Age band | Total | Employee | Employer |
|---|---:|---:|---:|
| 55 and below | 37.0% | 20.0% | 17.0% |
| Above 55 to 60 | 34.0% | 18.0% | 16.0% |
| Above 60 to 65 | 25.0% | 12.5% | 12.5% |
| Above 65 to 70 | 16.5% | 7.5% | 9.0% |
| Above 70 | 12.5% | 5.0% | 7.5% |

SPR handling:

- SPR year 1 and year 2 use graduated rates unless full-rate election is approved.
- SPR year 3 onward uses full rates.
- If a foreigner becomes PR mid-month, CPF applies from PR effective date for OW;
  AW depends on whether it is payable before or after PR effective date.

Rounding:

- Total CPF is rounded to nearest dollar.
- Employee CPF is rounded down to nearest dollar.
- Employer CPF is the difference.

The detailed statutory table must be stored in `payroll_rule_versions.rules_json`.

## 9. SDL

SDL applies to local and foreign employees rendering services in Singapore unless
exempt.

Per employee monthly raw SDL:

```text
if wage_cents <= 0 or sdl_exempt:
  raw_sdl_cents = 0
else:
  raw_sdl_cents = min(max(round_half_up(wage_cents * 25 / 10000), 200), 1125)
```

Organisation payable amount:

```text
total_sdl_cents = floor_to_dollar(sum(raw_sdl_cents))
```

## 10. Foreign Worker Levy

Levy applies to WP and S Pass holders. It is company cost only.

### S Pass

Current rule to snapshot:

```text
monthly_sp_levy_cents = 65000
daily_sp_levy_cents = ceil_to_cent(monthly_sp_levy_cents * 12 / 365)
payable_levy_cents = daily_sp_levy_cents * days_payable
```

Use monthly amount when the pass is active for the full calendar month.

### Services Work Permit

Services sector quota:

```text
overall_foreign_ratio = (wp_count + sp_count) / total_workforce
prc_wp_ratio = prc_wp_count / total_workforce
```

Limits to monitor:

- overall WP + SP cap: 35% for services;
- PRC WP sub-quota: 8% for services;
- S Pass sub-cap: 10% for services.

Current services WP levy table:

| Tier | Ratio | Higher-skilled | Basic-skilled |
|---|---:|---:|---:|
| Tier 1 | up to 10% | $300 | $450 |
| Tier 2 | above 10% to 25% | $400 | $600 |
| Tier 3 | above 25% to 35% | $600 | $800 |

Daily levy:

```text
daily_levy_cents = ceil_to_cent(monthly_levy_cents * 12 / 365)
```

The payroll item stores `quota_snapshot_json` because MOM's live quota can differ
from an internal estimate.

## 11. Reports

Daily store revenue:

```text
gross_sales = sum(order_items.gross_cents)
discounts = sum(order_items.discount_cents) + sum(orders.order_discount_cents)
net_sales = gross_sales - discounts
gst = sum(orders.gst_cents)
payments = sum(payments.amount_cents where posted)
```

Staff revenue:

```text
staff_service_sales = sum(order_items.net_cents where item_type='service' and staff_id = staff.id)
staff_commission = sum(commission_entries.commission_cents)
```

Payroll cost:

```text
payroll_company_cost = sum(payroll_items.company_cost_cents)
payroll_actual_staff_cost = sum(payroll_items.actual_staff_cost_cents)
payroll_cash_out = sum(payroll_items.net_pay_cents)
statutory_payable = employer_cpf + employee_cpf + sdl + foreign_worker_levy
owner_roi_cost = payroll_actual_staff_cost + allocated_store_overhead
```
