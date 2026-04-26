# Store Rule Overrides

Purpose: each store can run with different business rules without forking code
per store.

Core rule: the system must support store-specific configuration, but the
calculation engine stays shared. Store differences are data, not separate code.

Implementation shortcut: expose the differences as adjustable configuration
fields. The UI changes config values; the shared calculation code reads the
effective config for that store/entity/date.

## 1. Rule Scope Hierarchy

Rules can be defined at these scopes:

1. Group default.
2. Legal entity.
3. Store.
4. Service/product/card type override.
5. Staff override where explicitly allowed.

Resolution order:

```text
staff override
-> item override
-> store override
-> entity override
-> group default
```

Every calculated snapshot must store the rule/version used.

## 1.1 Configurable Fields

These are the fields that should be adjustable from settings/admin UI. They are
configuration values, not hardcoded per-store code.

### Store / entity tax config

| Field | Scope | Example values | Purpose |
|---|---|---|---|
| `gst_registered` | entity/store profile | `true`, `false` | Whether GST applies for that entity/store period. |
| `gst_number` | entity | `MXXXXXXX` | GST registration number shown on receipts/reports. |
| `gst_effective_from` | entity/store profile | `2024-01-01` | Start date for GST registration or rule. |
| `gst_effective_to` | entity/store profile | `null`, `2026-12-31` | End date for GST registration/rule. |
| `default_gst_mode` | store/item | `inclusive`, `exclusive`, `exempt` | Default GST calculation mode. |
| `price_display_mode` | store | `gst_inclusive`, `gst_exclusive`, `gst_absorbed`, `non_gst` | How customer-facing prices behave. |
| `gst_rate_bps` | country/rule version | `900` | GST rate in basis points. |
| `business_day_cutoff_time` | store | `03:00` | Which business date applies around midnight. |

### Store pricing config

| Field | Scope | Example values | Purpose |
|---|---|---|---|
| `service_price_cents` | store/service | `8800` | Store-specific service price. |
| `product_price_cents` | store/product | `3200` | Store-specific product price. |
| `card_sale_price_cents` | store/card type | `100000` | Store-specific card/package sale price. |
| `allow_manual_price_override` | store/role | `true`, `false` | Whether cashier can edit price. |
| `manual_price_requires_reason` | store | `true` | Audit requirement for manual price. |

### Discount / approval config

| Field | Scope | Example values | Purpose |
|---|---|---|---|
| `max_staff_discount_bps` | store/role | `500` | Staff/cashier max discount before approval. |
| `manager_discount_bps` | store/role | `1500` | Manager approval threshold. |
| `boss_discount_bps` | group | `5000` | Boss-only threshold. |
| `large_bill_threshold_cents` | store | `50000` | Large bill review threshold. |
| `refund_threshold_cents` | store/role | `10000` | Refund approval threshold. |

### Payment config

| Field | Scope | Example values | Purpose |
|---|---|---|---|
| `payment_method_enabled` | store/payment method | `true`, `false` | Which methods appear in POS. |
| `settlement_entity_id` | payment method | `entity_a` | Which legal entity settles this method. |
| `fee_bps` | payment method | `250` | Card/payment fee for reporting. |
| `is_card_deduction` | payment method | `true`, `false` | Whether it deducts member card balance. |

### Commission config

| Field | Scope | Example values | Purpose |
|---|---|---|---|
| `commission_scope_type` | rule | `group`, `entity`, `store`, `staff` | Where rule applies. |
| `commission_rate_bps` | rule | `1000` | Percent commission. |
| `fixed_amount_cents` | rule | `500` | Fixed commission. |
| `threshold_cents` | rule | `100000` | Tier threshold. |
| `cap_cents` | rule | `30000` | Commission cap. |
| `effective_from` | rule | `2026-01-01` | Rule start date. |
| `effective_to` | rule | `null` | Rule end date. |

### Attendance / payroll config

| Field | Scope | Example values | Purpose |
|---|---|---|---|
| `grace_late_minutes` | store/payroll rule | `5` | Late grace. |
| `grace_early_leave_minutes` | store/payroll rule | `5` | Early leave grace. |
| `ot_grace_minutes` | store/payroll rule | `15` | OT grace. |
| `ot_multiplier_bps` | staff term/rule | `15000` | OT multiplier. |
| `missing_clock_penalty_minutes` | store/payroll rule | `0`, `60` | Missing clock penalty. |
| `cpf_status` | staff term | `citizen`, `spr_year_1`, `exempt` | CPF rule input. |
| `sdl_exempt` | staff term | `true`, `false` | SDL rule input. |
| `levy_type` | work pass | `basic`, `skilled` | Levy rule input. |
| `levy_skill_tier` | work pass | `tier_1`, `tier_2` | Levy rule input. |

Minimum UI requirement:

- Each field must show current value.
- Each field must show inherited value if it comes from group/entity.
- Each override must show scope and effective date.
- Financial/payroll changes require reason and audit.
- Historical orders/payroll use the value that was effective at that time.

## 2. GST Differences By Store

Examples:

- Store A belongs to a GST-registered entity and charges GST.
- Store B belongs to a non-GST entity and does not charge GST.
- Store C uses GST inclusive pricing.
- Store D uses GST exclusive pricing.
- Some services/products can be GST exempt.
- GST rate can change by effective date, e.g. Singapore GST is 9% from
  2024-01-01.
- Some stores may keep customer-facing prices unchanged and absorb GST in the
  displayed price.
- Some stores may display a base price and add GST at checkout where legally
  allowed for that business context.

Required fields already exist:

- `entities.gst_registered`
- `entities.gst_number`
- `stores.entity_id`
- `stores.default_gst_mode`
- `services.gst_mode`
- `products.gst_mode`
- `orders.entity_id`
- `orders.store_id`
- `orders.gst_cents`
- `order_items.gst_cents`
- `settings`
- `payroll_rule_versions` or versioned settings for GST rate timeline.

Recommended store tax profile:

```json
{
  "store_id": "store_tpy",
  "entity_id": "entity_a",
  "gst_registered": true,
  "gst_number": "MXXXXXXX",
  "price_display_mode": "gst_inclusive",
  "gst_treatment": "charge_gst",
  "default_gst_mode": "inclusive",
  "effective_from": "2024-01-01"
}
```

Supported `price_display_mode`:

- `gst_inclusive`: customer sees final price including GST.
- `gst_exclusive`: displayed base price plus GST line at checkout where
  legally/commercially allowed.
- `gst_absorbed`: customer price stays fixed; system extracts GST from the
  price for reporting if the entity is GST registered.
- `non_gst`: no GST is charged because the entity/store is not GST registered.

Supported `gst_treatment`:

- `charge_gst`: GST is charged/accounted.
- `no_gst_not_registered`: no GST because entity is not GST registered.
- `exempt_item`: item is exempt.
- `zero_rated`: reserved for future if needed.

GST rate timeline should be versioned, not hardcoded:

```json
[
  { "country": "SG", "rate_bps": 700, "effective_from": "2007-07-01", "effective_to": "2022-12-31" },
  { "country": "SG", "rate_bps": 800, "effective_from": "2023-01-01", "effective_to": "2023-12-31" },
  { "country": "SG", "rate_bps": 900, "effective_from": "2024-01-01", "effective_to": null }
]
```

GST rule:

```text
effective_gst_mode =
  item.gst_mode
  -> store.default_gst_mode
  -> entity/group default

gst_rate_bps =
  rate version effective on order.business_date

if entity.gst_registered = false or price_display_mode = non_gst:
  gst_cents = 0
else if effective_gst_mode = exempt:
  gst_cents = 0
else if inclusive or gst_absorbed:
  gst_cents = net_cents - round_half_up(net_cents * 10000 / (10000 + gst_rate_bps))
else if exclusive:
  gst_cents = round_half_up(net_cents * gst_rate_bps / 10000)
```

Business-date rule:

- Use `orders.business_date` to choose GST rate for POS sales.
- For 24-hour operations around a GST rate change, allow a store accounting
  cutoff setting if the store treats early-morning sales as the previous
  business day.
- Store the chosen GST rate/version in the order calculation snapshot.

Order must snapshot:

- `entity_id`
- `store_id`
- `gst_cents`
- `taxable_amount_cents`
- GST mode per line.
- GST rate version/effective date in calculation JSON when available.
- `price_display_mode` or equivalent in `calc_json`.

Examples:

| Store scenario | Config | Customer sees | System stores |
|---|---|---|---|
| GST registered, inclusive | `gst_registered=true`, `gst_inclusive`, rate 9% | Final price includes GST. | GST extracted with 9/109 fraction. |
| GST registered, add GST | `gst_registered=true`, `gst_exclusive`, rate 9% | Base price plus GST line. | GST added at 9%. |
| GST registered, absorb GST | `gst_registered=true`, `gst_absorbed`, rate 9% | Same shelf price. | GST extracted from price. |
| Not GST registered | `gst_registered=false`, `non_gst` | No GST line. | `gst_cents=0`. |
| Exempt item | item `gst_mode=exempt` | No GST for that item. | line `gst_cents=0`. |

## 3. Price Differences By Store

Examples:

- Same service different price by store.
- Some stores use promotion package pricing.
- Some stores use inclusive GST display.
- Some stores allow manual price override, some do not.

Current schema has base prices:

- `services.base_price_cents`
- `products.base_price_cents`
- `member_card_types.sale_price_cents`

Recommended config:

- Use `settings` for store-level pricing policy first.
- If per-store item prices are needed, add a dedicated future table:
  `store_item_prices`.

Future table shape:

```sql
store_item_prices(
  id,
  store_id,
  item_type,
  item_id,
  price_cents,
  gst_mode,
  effective_from,
  effective_to,
  is_active,
  created_at,
  updated_at
)
```

Price resolution:

```text
store_item_price
-> item base price
-> manual price override if role/setting allows
```

Order line must snapshot:

- `description_snapshot`
- `unit_price_cents`
- `discount_cents`
- `gst_cents`
- assigned staff.

## 4. Commission Differences By Store

Examples:

- Store A gives 10% service commission.
- Store B gives 8%.
- Product commission differs by outlet.
- Some staff have role-specific rates.

Existing table:

- `commission_rules.scope_type`
- `commission_rules.scope_id`
- `commission_rules.item_type`
- `commission_rules.service_id`
- `commission_rules.product_id`
- `commission_rules.staff_role`
- `commission_rules.rate_bps`
- `commission_rules.fixed_amount_cents`
- `commission_rules.effective_from`
- `commission_rules.effective_to`

Rule scope:

```text
scope_type = group | entity | store | staff
scope_id = corresponding id
```

Commission entry must snapshot:

- `rule_id`
- `base_amount_cents`
- `rate_bps`
- `fixed_amount_cents`
- `commission_cents`
- `calc_json`

Payroll reads `commission_entries`, not live rules.

## 5. Payment Method Differences By Store

Examples:

- Some stores accept PayNow only.
- Some stores have card terminal.
- Some stores allow member card deduction.
- Fee rates differ by settlement entity.

Existing table:

- `payment_methods`
- `payment_methods.settlement_entity_id`
- `payment_methods.fee_bps`
- `payment_methods.is_card_deduction`

Recommended config:

- `payment_methods` can be entity/global first.
- If per-store enablement is needed, add future table:
  `store_payment_methods`.

Future table shape:

```sql
store_payment_methods(
  id,
  store_id,
  payment_method_id,
  is_enabled,
  sort_order,
  created_at,
  updated_at
)
```

POS must show only enabled methods for current store.

## 6. Attendance and Payroll Differences By Store

Examples:

- Different opening hours.
- Different late grace minutes.
- Different OT policy.
- Different unpaid leave penalty.
- Different staff cost assumptions per store.

Existing tables:

- `store_opening_hours`
- `store_holidays`
- `staff_shifts`
- `attendance_days`
- `payroll_rule_versions`
- `settings`
- `staff_employment_terms`
- `staff_work_passes`

Rule:

- Store-specific attendance policies live in `settings` or
  `payroll_rule_versions` with scope fields.
- Payroll snapshots the version used.
- Attendance day stores `calc_json`.

## 7. Work Pass, CPF, SDL and Levy Differences

These differ by staff, legal entity and statutory rule version, not arbitrary
store UI code.

Inputs:

- `staff.nationality`
- `staff.residency_status`
- `staff_employment_terms.cpf_status`
- `staff_work_passes.pass_type`
- `staff_work_passes.sector`
- `staff_work_passes.levy_type`
- `staff_work_passes.levy_skill_tier`
- `entities.cpf_submission_no`
- `entities.mom_account_ref`
- `payroll_rule_versions`

Rules:

- CPF applies by citizen/PR status.
- Foreigner levy is company cost.
- Levy never reduces employee net pay.
- Payroll item snapshots all statutory calculation outputs.

## 8. Boss Actual Staff Cost Differences

Actual staff cost is an owner-only management model. It is separate from net pay
and separate from statutory CPF/SDL/levy payable amounts.

Configurable fields:

| Field | Scope | Example | Meaning |
|---|---|---:|---|
| `quota_credit_unit_cents` | group/entity/store | `69200` | Internal value of one local headcount/quota unit. |
| `local_cost_employer_cpf_bps` | rule version | `1700` | Default owner planning rate for local staff aged 55 and below; statutory CPF still uses CPF version. |
| `quota_generated_units_bps` | staff term | `10000` | Local employee generates 1.0 internal quota unit. |
| `quota_consumed_units_bps` | staff term/work pass | `20000` | Foreign worker consumes 2.0 internal quota units. |
| `employer_benefit_cents` | staff/entity/store | variable | Insurance, medical, welfare or other benefits. |
| `housing_transport_cents` | staff/entity/store | variable | Dormitory, transport or housing allocation. |
| `training_cost_cents` | staff/entity/store | variable | Training or onboarding allocation. |
| `admin_overhead_cents` | store/entity | variable | Internal overhead allocation. |

Example model requested for testing:

- Singapore Citizen/PR planning cost can use salary + 17% employer CPF model
  for 55-and-below default planning. Older age bands still follow CPF rules.
- If the employee contributes one headcount unit, subtract `$692`.
- WP/SP staff who need headcount support add `$692 * required_units`.

The result is written to `payroll_items.actual_staff_cost_cents` and read by
P&L/ROI reports. It is never shown as an employee deduction.

## 9. UI Requirements

Every store-bound page must show:

- Current store.
- Whether current store/entity is GST registered.
- Current business date.
- Current rule source when relevant: group/entity/store/item/staff.

Settings pages must make overrides visible:

- Show inherited value.
- Show overridden value.
- Show effective date.
- Show who changed it.
- Require reason for high-risk financial/payroll changes.

POS must show:

- Current store.
- GST mode for order.
- Enabled payment methods for store.
- Price/discount policy warnings.

Reports must show:

- Store/entity filters.
- Rule snapshot or calculation version for payroll/GST/commission where
  relevant.

## 9. Data Integrity Rules

- Store-specific rule differences are configuration rows.
- Do not branch frontend/backend code by store name.
- Every financial calculation snapshots its inputs.
- Changing a rule only affects future calculations unless explicit
  recalculation is run.
- Closed bills and locked payroll remain immutable.
- Audit every rule change.
