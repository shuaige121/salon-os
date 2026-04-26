# Feature Modules v1

Purpose: describe Salon OS by business modules, not by route count. Each module
lists users, pages, required actions, data, formulas/rules, permissions and
launch priority.

Priority:

- `P0`: must work for daily operations.
- `P1`: needed for month-end/payroll correctness.
- `P2`: useful management/marketing/admin polish.

## 1. Multi-Store Control

Priority: `P0`

Who uses it:

- Boss: group overview and all stores.
- Finance: entity/store reporting and settings.
- Manager: assigned store operations.
- Staff: own scope only.

Pages:

- `/dashboard`
- `/settings/stores`
- `/settings/entities`
- `/settings/users`
- `/settings/roles`
- `/settings/opening-hours`
- `/403`

Required actions:

- Select store or show fixed store scope.
- View today status: sales, appointments, unpaid bills, missing clock alerts.
- Create/edit/close store.
- Create/edit legal entity.
- Create user, reset password, lock/unlock.
- Assign position template such as HR, finance, area manager, store manager,
  cashier or staff.
- Auto-check default permission bundle from template.
- Manually add/remove individual permissions for that user.
- Assign all stores or selected stores.
- Edit opening hours and holiday overrides.
- Deny unauthorized page access cleanly.

Data:

- `entities`
- `stores`
- `store_opening_hours`
- `store_holidays`
- `users`
- `user_roles`
- `user_store_access`
- `audit_logs`

Rules:

- Every store-bound row must be filtered by `user_store_access`.
- Boss can see all stores/entities.
- Highest admin/owner can assign other users' positions, permissions and store
  scopes.
- Finance can see finance/admin scope.
- Manager can see assigned stores.
- Staff can see own account and permitted POS/customer lookup only.
- Page visibility is based on effective permissions, not role name alone.

Permissions:

- Boss: all.
- Finance: entity, user, settings/report scope.
- Area manager: selected multiple stores.
- Store manager: assigned single store or selected stores.
- Staff: no admin settings except own account/session.

## 2. Cashier, Bills and Payments

Priority: `P0`

Runtime:

- Web route `/cashier` must work in normal browser.
- Store cashier terminal should run a desktop shell on Windows/macOS/Linux.
- The desktop shell embeds `/cashier`, auto-starts on OS login and provides
  device bridge for receipt printer, cash drawer, barcode/scanner and POS staff
  clock.
- The UI/business logic is shared. Do not build a separate second POS product.
- Desktop-only extras are runtime features: hardware acceleration, autostart,
  kiosk/window behavior, keep-awake, stable device id and local device bridge.

Who uses it:

- Cashier/staff: open bills and take payment.
- Manager: override, refund/void and end-of-day review.
- Finance/boss: audit, reports, refund review.

Pages:

- `/cashier`
- `/cashier/new/apply-discount`
- `/cashier/new/coupon-redeem`
- `/cashier/new/gift-redeem`
- `/bills`
- `/bills/:sn`
- `/approvals`

Required actions:

- Search/select customer or walk-in.
- Import appointment into cashier when appointment flow is enabled.
- Add service, product, member card top-up/package/manual line.
- Assign staff per service line.
- Apply line/order discount with reason and approval if above threshold.
- Redeem coupon and gift.
- Select payment method: cash, PayNow, card, member card, mixed payment.
- Save unpaid bill.
- Close bill.
- Print/share receipt.
- Refund or void with reason and audit.
- Approve/reject discount request.

Data:

- `orders`
- `order_items`
- `payments`
- `payment_methods`
- `payment_settlement_items`
- `refunds`
- `card_transactions`
- `customer_value_lots`
- `customer_value_movements`
- `customers`
- `member_cards`
- `services`
- `products`
- `staff`
- `commission_entries`
- `audit_logs`

Formulas/rules:

- `gross_cents = quantity * unit_price_cents`
- `net_cents = gross_cents - discount_cents`
- GST uses entity registration and item GST mode.
- `total_cents = sum(line_total_cents) - order_discount_cents`
- `paid_cents = sum(posted payments)`
- `balance_due_cents = total_cents - paid_cents`
- Payment gross, MDR/fee and expected net settlement are snapshotted per
  payment.
- Member card/package value uses source lots so original buy-in cost basis is
  preserved through top-up, bonus, package conversion, redemption and refund.
- Closed financial history is append-only. Refund/void creates separate rows.
- High discount/refund/void requires reason and audit.

Permissions:

- POS access: boss, manager, staff with POS/store access.
- Refund/void: boss, finance, manager.
- Discount approval: routed by threshold and role.

## 3. Customers and Member Cards

Priority: `P0`

Who uses it:

- Staff/cashier: lookup customer and card balance.
- Manager: customer profile, notes, card adjustment.
- Finance/boss: card liability, balances and audit.

Pages:

- `/members`
- `/members/:id`
- `/reports/customers/overview`
- `/reports/customers/retention`
- `/reports/customers/balance`
- `/reports/rfm`

Required actions:

- Search by phone/name.
- Create or edit customer.
- Open profile.
- Add note.
- View appointments/orders/cards/transactions.
- Issue member card.
- Adjust card balance with reason and audit.
- Merge duplicate.
- Export where allowed.

Data:

- `customers`
- `customer_notes`
- `member_card_types`
- `member_cards`
- `card_transactions`
- `customer_value_lots`
- `customer_value_movements`
- `orders`
- `appointments`
- `audit_logs`

Formulas/rules:

- Card ledger is append-only.
- Balance after transaction:
  `previous + topup + bonus - spend - refund + adjustment`.
- Customer-visible balance is a cache. Value lots are the accounting source of
  truth for original gross paid, net received, bonus, package units and refund
  basis.
- No negative card balance unless explicitly enabled in settings.
- Sensitive phone/history/LTV is role-gated.

Permissions:

- All authenticated roles can perform basic lookup.
- Manager+ can view full history.
- Finance/boss can view card liability and full LTV.
- Card balance adjustment requires manager+ and audit reason.

## 4. Appointments

Priority: `P1`

Who uses it:

- Cashier/manager: create and manage booking.
- Staff: view own assigned appointments.
- Customer portal later: public booking shell.

Pages:

- Target: `/appointments`
- Target: `/appointments/new`
- Target: `/appointments/:id`
- Current public shell: `/c`
- Cashier integration: `/cashier`

Required actions:

- Day/week calendar.
- Store filter and staff filter.
- Customer search or walk-in fields.
- Service picker.
- Staff picker.
- Date/time picker.
- Conflict warning.
- Create appointment.
- Create and confirm.
- Confirm, check in, cancel, no-show, complete.
- Open cashier with `appointment_id`.
- Open customer profile.

Data:

- `appointments`
- `appointment_services`
- `appointment_resources`
- `customers`
- `services`
- `staff`
- `staff_shifts`
- `staff_time_blocks`
- `resources`
- `audit_logs`

Formulas/rules:

- Appointment end time follows service duration.
- Staff conflict when `new_start < existing_end AND new_end > existing_start`.
- Check conflicts against appointments, time blocks and strict shift mode.
- Manager override requires reason and audit.
- Completed appointment links to `completed_order_id`.

Permissions:

- Boss/manager/cashier can manage.
- Staff can read own assigned appointments.
- Public customer portal must not expose staff/payroll data.

## 5. Staff, Work Pass and Employment Terms

Priority: `P0`

Who uses it:

- Boss/finance: full HR/payroll view.
- Manager: assigned-store staff operations.
- Staff: own limited profile.

Pages:

- `/staff`
- `/staff/:id`
- Target: `/staff/new`
- Target: `/staff/:id/terms/new`
- Target: `/staff/:id/work-passes/new`
- Target: `/staff/:id/contracts`
- `/settings/departments`
- `/settings/staff-costs`

Required actions:

- View staff directory.
- Filter by store, role, status, nationality, pass type/expiry.
- Create/edit staff.
- Run onboarding wizard.
- Select employment template.
- Generate contract draft.
- Upload/mark signed contract.
- Add employment term.
- Add/update work pass.
- Assign store.
- Deactivate staff.
- View payroll/commission/attendance history.
- View payslip where allowed.

Data:

- `staff`
- `staff_store_assignments`
- `staff_employment_terms`
- `staff_work_passes`
- Target: `staff_contracts`
- Target: `contract_templates`
- `attendance_days`
- `commission_entries`
- `payroll_items`
- `audit_logs`

Rules:

- Staff base salary is captured when the staff signs/joins, through
  `staff_employment_terms`.
- Payroll reads active employment terms by payroll period.
- Contract generation can be automated from templates and employment terms.
- Store assignment can be multi-store.
- Employment terms are versioned by effective dates.
- Work pass records are historical and must show current/expired/cancelled.
- Nationality/residency impacts CPF and levy.
- NRIC/FIN and salary fields are sensitive.

Permissions:

- Boss/finance: full.
- Manager: scoped non-payroll fields and assigned store staff.
- Staff: own limited profile.
- Salary/NRIC/FIN visibility is gated.

## 6. Attendance and Clocking

Priority: `P0`

Who uses it:

- Staff: clock in/out and breaks.
- Manager: fix missing clocks and approve OT/unpaid leave.
- Finance/payroll: validate period before payroll.

Pages:

- POS clock panel launched from `/cashier` or target `/cashier/clock`
- `/m`
- `/m/clock`
- `/staff/attendance`
- Target alias: `/attendance`

Required actions:

- Clock in.
- Clock out.
- Start break.
- End break.
- POS staff lookup by staff code, PIN or QR.
- View current status, assigned store, last event and shift.
- Fix clock with reason.
- Approve OT.
- Approve unpaid leave.
- Export attendance.
- Open staff.

Data:

- `attendance_logs`
- `attendance_days`
- `staff_shifts`
- `staff_store_assignments`
- `leave_requests`
- `audit_logs`

Formulas/rules:

- `scheduled_minutes = shift duration - break_minutes`
- `worked_minutes = clocked_out - clocked_in - actual_break`
- Late/early/OT uses grace settings.
- Missing clock marks day `incomplete`.
- Payroll cannot lock incomplete attendance unless fixed/approved.
- Fixing/voiding raw clock events requires reason and audit.

Permissions:

- Staff: own clock only from POS/Kiosk or fallback mobile.
- POS operator session can open the clock panel but cannot clock for a staff
  member without staff PIN/QR/code confirmation.
- Manager: assigned store fixes and approvals.
- Finance/payroll/boss: review and payroll validation.

Employee clock implementation rule:

- Primary clocking happens on the store POS / cashier device.
- POS shows a hardcoded "员工打卡" entry from `/cashier` or a dedicated
  `/cashier/clock` target page.
- Staff identifies on POS by staff code, PIN or QR before writing a clock event.
- POS clock page is a hardcoded four-action page: clock in, clock out, start
  break, end break.
- Store context comes from the POS device/session/store selector.
- Write `attendance_logs.source = pos` and a stable `device_id` for the POS
  terminal when the event is captured on POS.
- Use mobile-responsive web as fallback only, not native app first.
- If staff opens `/login` on phone, staff can still route to `/m`, but `/m` is
  not the main attendance device.
- `/m` remains a hardcoded staff hub, not a configurable portal.
- `/m/clock` remains a fallback four-action page when enabled.
- Store assignment comes from `user_store_access` / `staff_store_assignments`.
- Current shift and last clock event come from API/database.
- Do not hardcode employee identity, store id, salary, attendance result or
  permission result in frontend code.
- PWA install prompt can be added later, but the first version is just a mobile
  webpage.

## 7. Commission

Priority: `P1`

Who uses it:

- Boss/finance/payroll: configure and approve.
- Manager: review scoped performance.
- Staff: own commission view later.

Pages:

- `/schemes/commission`
- `/reports/staff/commission`
- Target alias: `/commission`

Required actions:

- Create commission rule.
- Duplicate rule.
- End rule.
- Test calculation.
- Recalculate open period.
- Approve commission.
- Export.
- Open order.

Data:

- `commission_rules`
- `commission_entries`
- `orders`
- `order_items`
- `staff`
- `audit_logs`

Formulas/rules:

- Commission base excludes GST, void/refund lines and non-eligible items.
- Rule types: percent, fixed, tiered.
- Split staff by split basis points.
- Commission becomes payrollable after closed order/payment condition.
- Payroll lock attaches `payroll_run_id`.

Permissions:

- Boss/finance/payroll: write/approve.
- Manager: scoped read/review.
- Staff: own read only later.

## 8. Payroll, CPF, SDL and Levy

Priority: `P1`

Who uses it:

- Finance/payroll: prepare payroll.
- Boss: approve/lock.
- Accountant: export statutory/bank files.
- Staff: own payslip after paid.

Pages:

- Target: `/payroll`
- Target: `/payroll/:id`
- Current: `/reports/staff/payroll`
- Current: `/settings/payroll`
- Current: `/settings/cpf`
- Current: `/settings/staff-costs`

Required actions:

- Create payroll run.
- Open payroll run.
- Recalculate draft.
- Add adjustment.
- Approve.
- Lock.
- Mark paid.
- Download payslips.
- Export bank file.
- Export CPF/SDL.
- Export levy summary.
- Open staff.

Data:

- `payroll_runs`
- `payroll_items`
- `payroll_adjustments`
- `payroll_rule_versions`
- `cpf_calculations`
- `sdl_calculations`
- `levy_calculations`
- `attendance_days`
- `commission_entries`
- `staff_employment_terms`
- `staff_work_passes`
- `audit_logs`

Formulas/rules:

- Gross = base/hourly/OT/commission/allowance/bonus - deductions.
- Net = gross - employee CPF - employee deductions.
- Company cost = gross + employer CPF + SDL + foreign worker levy.
- Boss actual staff cost = company cost + internal owner allocations + quota
  consumption cost - quota credit.
- Foreign worker levy never reduces employee net pay.
- CPF applies to Singapore citizens and PRs based on status/year/age/wage.
- SDL and levy use rule versions.
- Staff cost owner model uses `payroll_rule_versions.rule_type = staff_cost`.
- Locked payroll is immutable. Corrections use later adjustments.

Permissions:

- Finance/payroll: prepare and export.
- Boss: approve/lock.
- Accountant: read/export.
- Staff: own payslip after paid.

## 9. Reports and Audit

Priority: `P0` for daily revenue/audit; `P1` for GST/CPF/IR8A; `P2` for advanced
RFM/retention.

Who uses it:

- Boss: group health, P&L and exceptions.
- Finance: statutory, payroll, GST, audit.
- Manager: assigned-store operational reports.

Pages:

- `/reports`
- `/reports/revenue/*`
- `/reports/pnl/*`
- `/reports/store-pnl`
- `/reports/customers/*`
- `/reports/staff/*`
- `/reports/gst`
- `/reports/gst/f5`
- `/reports/compliance/cpf`
- `/reports/compliance/ir8a`
- `/reports/audit`
- Compatibility: `/reports/cpf`, `/reports/ir8a`

Required actions:

- Filter by store/date/period/staff/customer/service/payment method.
- Export.
- Open drilldowns: bill, store, staff, service, member, payroll.
- Search audit by actor/action/subject/store/date.
- Open audit subject.
- Run or view automatic reconciliation.
- Show warnings when orders, payments, refunds, card ledger, GST or commission
  do not balance.
- Prepare invoice draft from closed bill(s).

Data:

- `orders`
- `order_items`
- `payments`
- `payment_settlement_items`
- `refunds`
- `card_transactions`
- `customer_value_lots`
- `customer_value_movements`
- `customers`
- `member_cards`
- `staff`
- `attendance_days`
- `commission_entries`
- `payroll_runs`
- `payroll_items`
- `cpf_calculations`
- `sdl_calculations`
- `levy_calculations`
- `audit_logs`
- `report_exports`
- Target: `reconciliation_runs`
- Target: `reconciliation_items`
- Target: `invoices`
- Target: `invoice_items`

Rules:

- Every export preserves filter context.
- Sensitive financial/payroll/member data is role-gated.
- Audit is append-only and searchable.
- Daily store reconciliation should balance closed orders, posted payments,
  refunds, settlement net/fees, card movements, value lots and GST.
- Mismatches create warnings for manager/finance.
- Invoice drafts should be generated from closed bills instead of manually
  typed from scratch.

Permissions:

- Boss/finance: all reports.
- Manager: assigned-store operational reports.
- Staff: no global reports.

## 10. Schemes, Marketing and Admin

Priority: `P2` except coupon/gift POS redemption which is `P0` if used at
cashier.

Who uses it:

- Boss/finance: configure.
- Manager: read promo structures.
- Staff: use eligible coupon/gift at POS.

Pages:

- `/schemes`
- `/schemes/card-type`
- `/schemes/times-card`
- `/schemes/coupon`
- `/schemes/gift`
- `/schemes/integral`
- `/admin`
- `/admin/coupons`
- `/admin/coupons/issue`
- `/admin/gifts`
- `/admin/gifts/new`
- `/admin/users`

Required actions:

- New/edit/deactivate card type.
- New/edit/deactivate package/times card.
- New/issue/edit/archive coupon.
- New/issue/edit/archive gift.
- New/edit/deactivate points rule.
- Reset/lock/admin users.

Data:

- `member_card_types`
- Coupon API/tables.
- Gift API/tables.
- `users`
- `user_roles`
- `user_store_access`
- `audit_logs`

Rules:

- POS can redeem eligible coupon/gift.
- Creation/edit/archive is finance-grade.
- Admin user changes require audit.

Permissions:

- Boss/finance: write.
- Manager: promo read where allowed.
- Staff: POS redemption only.

## 11. Communications, Complaints, Notify and Share

Priority: `P2`

Who uses it:

- Manager/finance/boss: customer conversations and complaints.
- Staff: no global WA/customer conversation access.

Pages:

- `/wa`
- `/wa/history`
- `/wa/broadcast`
- `/wa/templates`
- `/complaints`
- `/complaints/:id`
- `/complaints/categories`
- `/complaints/sla`
- `/notify`
- `/share`

Required actions:

- View WA history.
- Reply.
- Filter and open member.
- Create/send/schedule/test broadcast.
- New/edit/archive templates.
- Open complaint.
- Update complaint status.
- Add note.
- Edit complaint categories and SLA.
- New notify campaign.
- Upload/copy/publish shared content.

Data:

- WA conversation/message tables when live.
- Customers/members.
- Complaint tables/settings when live.
- Notify campaign/template tables when live.
- Share/content library tables when live.

Rules:

- Customer conversation content is PII.
- Staff cannot access global WA logs.
- Complaint actions should keep timeline/audit.

Permissions:

- Boss/finance/manager.
- Staff denied unless a future scoped workflow is added.

## 12. MRRJ Sync and Current Data Import

Priority: `P1` for production data readiness.

Who uses it:

- Boss/finance/admin operator.

Pages:

- Target: `/admin/mrrj-sync`
- API already exists: `/api/admin/mrrj-sync/runs`, `/api/admin/mrrj-sync/items`,
  `/api/admin/mrrj-sync/run`

Required actions:

- View sync health.
- View latest runs.
- View item errors.
- Filter by target date/store/endpoints.
- Refresh.
- Dry-run sync.
- Full sync only after enabled.
- Open API health.
- Open run/item detail.
- Show credentials-not-configured state.

Data:

- `mrrj_sync_runs`
- `mrrj_sync_cursors`
- `mrrj_sync_items`
- Future mappings to business tables.

Rules:

- Credentials are Cloudflare secrets only.
- UI must never expose `MRRJ_MOBILE`, `MRRJ_PASSWORD`, `INGEST_SECRET`,
  `MRRJ_SYNC_SECRET` or `JWT_SECRET`.
- Cron remains disabled until dry-run counts match source export counts.
- Old R2 ingest pipeline must not write into lean schema.

Permissions:

- Boss/finance only.

## 13. Employee POS/Kiosk Clock Mode

Priority: `P0`

This is a product constraint for all staff-facing pages.

Intent:

- Employees clock in/out at the store POS / cashier device by default.
- No native app for the first version.
- UI is intentionally simple and mostly hardcoded.
- Backend still reads real session, staff, store, shift and clock data.

Pages:

- `/login`
- `/m`
- `/m/clock`
- Target: `/cashier/clock` or POS clock modal launched from `/cashier`
- Future own-profile shortcut from `/m`
- Future own-commission/payslip read-only shortcut from `/m`

Hardcoded in frontend:

- POS clock layout.
- Staff mobile fallback navigation layout.
- The main shortcuts shown in `/m`.
- The four clock buttons.
- Staff-friendly labels and warning copy.
- Basic POS order: cashier/POS -> staff clock panel -> staff PIN/QR/code ->
  clock action.
- Basic fallback mobile order: login -> mobile hub -> clock.

Not hardcoded:

- Login credentials.
- Staff id.
- Store id.
- Role/permissions.
- Current shift.
- Last clock event.
- Clock status.
- Attendance calculations.
- Salary/payroll/commission values.

Required POS flow:

1. POS/cashier device is already opened in a store context.
2. Cashier/manager taps "员工打卡".
3. Staff selects name or scans/enters staff code.
4. Staff confirms with PIN/QR/code.
5. UI shows staff, store, current status, last event and today's shift.
6. Staff taps one of four buttons.
7. Backend writes `attendance_logs` with `source = pos`, `store_id`, `staff_id`,
   event type, timestamp and POS `device_id`.
8. Manager/payroll pages later calculate and approve `attendance_days`.

Fallback mobile flow:

1. Staff opens the website on phone.
2. Staff logs in with login name and password.
3. If role is `staff`, landing can be `/m`.
4. Staff opens `/m/clock`.
5. UI shows current staff, assigned store, current status, last event and
   today's shift.
6. Staff taps one of four buttons.
7. Backend writes `attendance_logs` with `source = mobile`.
8. Manager/payroll pages later calculate and approve `attendance_days`.

Reasoning:

- POS/Kiosk clocking reduces fake outside-store clocking and avoids asking every
  staff member to use their own phone.
- The POS terminal already has store context, which matters for multi-store
  attendance.
- Hardcoding POS clock UX keeps the build small and reliable.
- Data and permissions must stay dynamic because multiple stores, work passes,
  payroll and audit depend on correct records.
- If a staff user moves stores or changes status, the POS clock panel and
  fallback mobile page must reflect database state without a code change.

## MVP Build Order

1. Multi-store/session/scope shell.
2. Cashier, bills, payments and member cards.
3. Staff profile, work pass and attendance.
4. Daily revenue, bills audit and basic P&L.
5. Commission rules and commission report.
6. Payroll run, CPF/SDL/levy snapshots and exports.
7. Appointments.
8. MRRJ sync admin page and controlled enablement.
9. Marketing/admin polish: coupons, gifts, WA, complaints, notify/share.
