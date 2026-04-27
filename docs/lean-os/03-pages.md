# Page Spec

Target routes are intentionally direct. Remove or defer pages not listed here
unless they are needed by an existing migration/admin task.

Permission notes:

- Store scoped pages always filter by `user_store_access`.
- `owner` can access all pages.
- `staff` sees only own records except POS/customer lookup when also assigned cashier access.

## 1. Auth

### `/login`

Shows: login name, password, remember device checkbox, error message.

Buttons/links: `Sign in`, `Forgot password` disabled text, language switch.

Reads/writes: `users.login_name`, `users.password_hash`, `users.status`, `users.failed_login_count`, `users.locked_until`, `users.last_login_at`.

API: `POST /api/auth/login`.

Permissions: public.

### `/change-password`

Shows: current password, new password, confirm password, password rule hint.

Buttons/links: `Save password`, `Back to login`.

Reads/writes: `users.password_hash`, `users.password_changed_at`.

API: `POST /api/auth/change-password`.

Permissions: authenticated user only.

## 2. Dashboard

### `/dashboard`

Shows: store selector, business date, appointments today, sales today, unpaid orders,
cash total, card balance changes, staff on shift, missing clock-out alerts.

Buttons/links: `New appointment`, `Open cashier`, `View daily report`, `Clock page`,
`Payroll alerts`.

Reads: `stores`, `appointments`, `orders`, `payments`, `attendance_days`, `staff_shifts`,
`payroll_runs`.

API: `GET /api/dashboard?store_id=&date=`.

Permissions: owner, area_manager, store_manager, cashier. Staff sees own mini dashboard.

## 3. Appointments

### `/appointments`

Shows: day/week calendar, store selector, staff filter, appointment cards with customer,
services, staff, status, time.

Buttons/links: `New appointment`, `Confirm`, `Check in`, `Cancel`, `Mark no-show`,
`Open cashier`, `Customer profile`.

Reads: `appointments`, `appointment_services`, `customers`, `services`, `staff`,
`staff_shifts`, `staff_time_blocks`.

Writes: `appointments.status`, `appointments.checked_in_at`, cancellation fields.

API: `GET /api/appointments`, `PATCH /api/appointments/:id/status`.

Permissions: owner, area_manager, store_manager, cashier. Staff sees own assigned appointments.

### `/appointments/new`

Shows: customer search, walk-in fields, service picker, staff picker, date/time picker,
duration, conflict warnings, notes.

Buttons/links: `Create appointment`, `Create and confirm`, `Override conflict`,
`Back to calendar`.

Reads: `customers`, `services`, `staff`, `staff_shifts`, `staff_time_blocks`,
existing `appointments`.

Writes: `appointments`, `appointment_services`, `audit_logs` on override.

API: `POST /api/appointments`, `GET /api/appointments/availability`.

Permissions: owner, area_manager, store_manager, cashier.

### `/appointments/[id]`

Shows: appointment details, customer contact, service list, assigned staff, timeline,
audit summary.

Buttons/links: `Edit`, `Confirm`, `Check in`, `Open cashier`, `Complete`, `Cancel`,
`Customer profile`.

Reads/writes: `appointments`, `appointment_services`, `audit_logs`.

API: `GET /api/appointments/:id`, `PATCH /api/appointments/:id`.

Permissions: same as `/appointments`; staff read-only for own appointment.

## 4. POS and Bills

### `/cashier`

Shows: store, customer search, appointment import, service/product picker, order cart,
assigned staff per line, discounts, member card balance, payment panel,
settlement preview and value-lot preview.

Buttons/links: `Add service`, `Add product`, `Apply discount`, `Use member card`,
`Take payment`, `Save unpaid`, `Void line`, `Close bill`, `Print/Share receipt`.

Reads: `customers`, `services`, `products`, `member_cards`, `customer_value_lots`,
`payment_methods`, `appointments`, `staff`.

Writes: `orders`, `order_items`, `payments`, `payment_settlement_items`,
`card_transactions`, `customer_value_lots`, `customer_value_movements`,
`commission_entries`, `audit_logs`.

API: `POST /api/orders`, `PATCH /api/orders/:id`, `POST /api/orders/:id/payments`,
`POST /api/orders/:id/close`.

Permissions: owner, area_manager, store_manager, cashier.

### `/orders`

Shows: bill list by date/store/status, customer, total, paid, balance due, cashier,
payment method.

Buttons/links: `Open bill`, `New bill`, `Export CSV`, filters.

Reads: `orders`, `payments`, `customers`, `stores`.

API: `GET /api/orders`.

Permissions: owner, area_manager, store_manager, cashier, accountant.

### `/orders/[id]`

Shows: bill header, item lines, payments, settlement snapshot, card
transactions, value lots, refund basis, commission preview, audit timeline.

Buttons/links: `Refund`, `Void`, `Print`, `Edit if open`, `Customer profile`,
`Appointment`.

Reads/writes: `orders`, `order_items`, `payments`, `payment_settlement_items`,
`refunds`, `card_transactions`, `customer_value_lots`,
`customer_value_movements`, `commission_entries`, `audit_logs`.

API: `GET /api/orders/:id`, `POST /api/orders/:id/refund`, `POST /api/orders/:id/void`.

Permissions: owner, area_manager, store_manager, cashier read/write; accountant read/refund
with approval; staff own commission read only.

## 5. Customers and Cards

### `/customers`

Shows: search, phone, name, home store, card balance, last visit, total spend, status.

Buttons/links: `New customer`, `Open profile`, `Merge duplicate`, `Export`.

Reads/writes: `customers`, `member_cards`, `orders`.

API: `GET /api/customers`, `POST /api/customers`.

Permissions: owner, area_manager, store_manager, cashier. Staff lookup only if assigned POS.

### `/customers/[id]`

Shows: profile, notes, appointments, orders, cards, card transactions, value
lots, package unit basis and contact consent.

Buttons/links: `Edit profile`, `New appointment`, `Open cashier`, `Issue card`,
`Adjust card balance`, `Add note`.

Reads/writes: `customers`, `customer_notes`, `appointments`, `orders`, `member_cards`,
`card_transactions`, `customer_value_lots`, `customer_value_movements`,
`audit_logs`.

API: `GET /api/customers/:id`, `PATCH /api/customers/:id`, `POST /api/cards/:id/adjust`.

Permissions: same as customer list. Card adjustment requires store_manager or above.

## 6. Staff and Attendance

### `/staff`

Shows: staff list, store, role title, status, nationality, pass type, pass expiry,
CPF status, primary store.

Buttons/links: `New staff`, `Open profile`, `Export`, filters.

Reads: `staff`, `staff_store_assignments`, `staff_work_passes`, `staff_employment_terms`.

API: `GET /api/staff`.

Permissions: owner, area_manager, store_manager, payroll_admin, accountant read.

### `/staff/[id]`

Shows: personal profile, employment terms, work pass, store assignments, attendance,
commission, payroll history, audit timeline.

Buttons/links: `Edit profile`, `Add employment term`, `Add work pass`, `Assign store`,
`Deactivate`, `View payslip`.

Reads/writes: `staff`, `staff_employment_terms`, `staff_work_passes`,
`staff_store_assignments`, `audit_logs`.

API: `GET /api/staff/:id`, `PATCH /api/staff/:id`, `POST /api/staff/:id/terms`,
`POST /api/staff/:id/work-passes`.

Permissions: owner, area_manager, payroll_admin. Store_manager can edit non-payroll fields
for assigned stores. Staff can read own limited profile.

### `/attendance`

Shows: daily attendance grid, scheduled shift, clock in/out, late, early leave,
OT, incomplete records.

Buttons/links: `Fix clock`, `Approve OT`, `Approve unpaid leave`, `Export`,
`Open staff`.

Reads/writes: `attendance_logs`, `attendance_days`, `staff_shifts`, `leave_requests`.

API: `GET /api/attendance`, `POST /api/attendance/fix`, `POST /api/attendance/approve`.

Permissions: owner, area_manager, store_manager, payroll_admin. Staff own read only.

### `/m/clock`

Shows: current user, assigned store, current status, last clock event, today's shift.

Buttons/links: `Clock in`, `Clock out`, `Start break`, `End break`.

Reads/writes: `attendance_logs`, `staff_shifts`, `staff_store_assignments`.

API: `POST /api/mobile/clock`.

Permissions: authenticated staff for own account.

## 7. Commission and Payroll

### `/commission`

Shows: commission entries by period/store/staff, order link, rule, base, amount, status.

Buttons/links: `Recalculate open period`, `Approve`, `Export`, `Open order`.

Reads/writes: `commission_entries`, `commission_rules`, `orders`, `order_items`.

API: `GET /api/commission`, `POST /api/commission/recalculate`,
`POST /api/commission/approve`.

Permissions: owner, area_manager, payroll_admin. Staff own read only.

### `/payroll`

Shows: payroll run list, entity/store, period, status, gross, net, CPF, SDL, levy,
company cost and boss actual staff cost.

Buttons/links: `New payroll run`, `Open run`, `Export bank file`, `Export CPF/SDL`,
`Export levy summary`.

Reads/writes: `payroll_runs`, `payroll_items`.

API: `GET /api/payroll/runs`, `POST /api/payroll/runs`.

Permissions: owner, payroll_admin, accountant read/export.

### `/payroll/[id]`

Shows: staff payslip rows, attendance summary, commission summary, CPF/SDL/levy,
net pay, company cost, boss actual cost allocation, validation warnings.

Buttons/links: `Recalculate draft`, `Add adjustment`, `Approve`, `Lock`, `Mark paid`,
`Download payslips`, `Open staff`.

Reads/writes: `payroll_runs`, `payroll_items`, `payroll_adjustments`,
`cpf_calculations`, `sdl_calculations`, `levy_calculations`, `audit_logs`.

API: `GET /api/payroll/runs/:id`, `POST /api/payroll/runs/:id/recalculate`,
`POST /api/payroll/runs/:id/approve`, `POST /api/payroll/runs/:id/lock`.

Permissions: owner approves/locks; payroll_admin prepares; accountant exports; staff own payslip after paid.

## 8. Reports

### `/reports/daily`

Shows: sales by store/date, payments, expected settlement, unpaid bills,
refunds, card topups, value-lot movement, appointments, staff clock summary.

Buttons/links: `Export CSV`, `Print`, `Open bill`, `Open staff`.

Reads: `orders`, `order_items`, `payments`, `payment_settlement_items`,
`refunds`, `card_transactions`, `customer_value_movements`, `appointments`,
`attendance_days`.

API: `GET /api/reports/daily`.

Permissions: owner, area_manager, store_manager, accountant.

### `/reports/revenue`

Shows: revenue by date/store/category/service/staff/payment method and
settlement/value-lot impact.

Buttons/links: filters, `Export CSV`, drilldown links to bills.

Reads: `orders`, `order_items`, `payments`, `payment_settlement_items`,
`customer_value_lots`, `customer_value_movements`, `services`, `products`,
`staff`.

API: `GET /api/reports/revenue`.

Permissions: owner, area_manager, store_manager for scoped stores, accountant.

### `/reports/payroll`

Shows: payroll cost by entity/store/staff, CPF, SDL, levy, commission, OT,
company cost and boss actual staff cost for ROI/P&L.

Buttons/links: `Export`, `Open payroll run`, `Open staff`.

Reads: `payroll_runs`, `payroll_items`, `cpf_calculations`, `sdl_calculations`,
`levy_calculations`, `commission_entries`.

API: `GET /api/reports/payroll`.

Permissions: owner, payroll_admin, accountant.

### `/reports/audit`

Shows: audit search by actor, action, subject, store, date.

Buttons/links: `Open subject`, `Export`.

Reads: `audit_logs`.

API: `GET /api/audit`.

Permissions: owner, accountant, payroll_admin for payroll subjects only.

## 9. Settings

### `/settings/stores`

Shows: entities, stores, opening hours, holidays.

Buttons/links: `New store`, `Edit`, `Close store`, `Opening hours`, `Holiday override`.

Tables: `entities`, `stores`, `store_opening_hours`, `store_holidays`.

API: `GET/POST/PATCH /api/settings/stores`.

Permissions: owner, area_manager limited, accountant read.

### `/settings/users`

Shows: users, roles, store access, status, last login.

Buttons/links: `New user`, `Reset password`, `Lock/unlock`, `Assign stores`.

Tables: `users`, `user_roles`, `user_store_access`.

API: `GET/POST/PATCH /api/users`.

Permissions: owner only; area_manager can request, not grant owner/payroll roles.

### `/settings/catalog`

Shows: service categories, services, products, prices, duration, commission eligibility.

Buttons/links: `New service`, `New product`, `Deactivate`, `Import CSV`.

Tables: `service_categories`, `services`, `products`.

API: `GET/POST/PATCH /api/catalog`.

Permissions: owner, area_manager, store_manager for assigned stores if local prices are allowed.

### `/settings/commission`

Shows: commission rules, effective dates, scope, item filters, rate/fixed amount.

Buttons/links: `New rule`, `Duplicate`, `End rule`, `Test calculation`.

Tables: `commission_rules`.

API: `GET/POST/PATCH /api/settings/commission-rules`.

Permissions: owner, payroll_admin.

### `/settings/payroll`

Shows: CPF/SDL/levy rule versions, attendance deduction settings, OT settings,
payroll lock settings.

Buttons/links: `New rule version`, `Retire version`, `Test staff calculation`.

Tables: `payroll_rule_versions`, `settings`.

API: `GET/POST/PATCH /api/settings/payroll-rules`.

Permissions: owner, payroll_admin. Accountant read.

### `/settings/payment-methods`

Shows: payment methods, settlement entity, MDR/fees, expected settlement delay
and active status.

Buttons/links: `New payment method`, `Edit`, `Deactivate`.

Tables: `payment_methods`.

API: `GET/POST/PATCH /api/settings/payment-methods`.

Permissions: owner, accountant.

## Deferred Pages

These should not block MVP: WhatsApp broadcast/history/templates, complaint SLA,
content share, marketing coupons/gifts, advanced RFM, public customer portal.
