# Permissions and Audit Spec

## 1. Access Model

Every request resolves:

```text
user -> admin level -> position templates -> explicit permission overrides
     -> user_store_access -> requested store/entity scope
```

Rules:

- Super admin / owner bypasses store scope and can assign other users.
- All other roles must have explicit `user_store_access` for store-scoped data.
- Position templates grant a default bundle of permissions.
- A user's permissions can be manually added or removed after applying a
  template.
- Payroll and staff compensation data require role permission even if the user has store access.
- Staff can read their own appointments, attendance, commission and payslips.
- API must enforce permissions. UI hiding is convenience only.

## 1.1 Super Admin, Position Templates and Store Scope

Highest admin:

- Product role: `super_admin` or backend `owner`.
- Can create users.
- Can assign position templates.
- Can manually add/remove individual permissions.
- Can assign store scope for each user.
- Can grant all stores or selected stores.
- Can lock/unlock users and reset passwords.
- All changes write `audit_logs`.

Position template:

- A named job/function such as `HR`, `Finance`, `Area Manager`, `Store Manager`,
  `Cashier`, `Staff`, `Payroll`.
- Applying a template auto-checks a default permission bundle.
- Super admin can then uncheck specific functions for that user.
- Manual overrides are user-specific and should be visible in UI.

Store scope:

- `all_stores`: only super admin/owner by default.
- `selected_stores`: user can access only checked stores.
- `own_store`: staff/default cashier mode.
- `own_records`: staff can see own attendance/commission/payslip.

Area manager:

- Uses a manager/area-manager position template.
- Super admin checks multiple stores in `user_store_access`.
- Area manager sees dashboard, operations, staff, attendance and reports only
  for selected stores.

Permission resolution:

```text
template permissions
+ explicit allow overrides
- explicit deny overrides
= effective permissions

effective permissions
+ selected store access
= pages/actions/data the user can actually use
```

Example:

```text
User: Mary
Template: HR
Auto permissions: staff.view, staff.edit, work_pass.view, attendance.view
Manual remove: salary.view
Stores: Orchard, Tampines
Result: Mary can manage HR data for Orchard/Tampines but cannot see salary.
```

Recommended future tables:

```sql
position_templates(
  id,
  code,
  name,
  description,
  is_system,
  is_active,
  created_at,
  updated_at
);

position_template_permissions(
  id,
  template_id,
  permission_key,
  default_enabled,
  created_at,
  updated_at
);

user_permission_overrides(
  id,
  user_id,
  permission_key,
  effect, -- allow | deny
  reason,
  granted_by,
  created_at,
  updated_at
);
```

Existing tables that already support part of this:

- `users`
- `user_roles`
- `user_store_access`
- `audit_logs`

MVP shortcut:

- Use `user_roles.role` as the position template code.
- Use `user_store_access` for selected stores.
- Add explicit permission override table later if the current role model is not
  flexible enough.

## 1.2 Permission Keys By Function

These keys are the product-level checkboxes that drive visible pages/actions.

| Function | Example permission keys | Typical template |
|---|---|---|
| Dashboard | `dashboard.view` | all staff |
| POS | `pos.access`, `pos.discount`, `pos.refund`, `pos.void` | cashier, manager |
| Members | `member.view`, `member.edit`, `member.adjust_card`, `member.view_ltv` | cashier, manager, finance |
| Staff HR | `staff.view`, `staff.edit`, `staff.view_nric`, `work_pass.edit` | HR, manager |
| Salary | `staff.view_salary`, `payroll.view` | finance, payroll |
| Attendance | `attendance.view`, `attendance.fix`, `attendance.approve_ot` | manager, HR, payroll |
| Commission | `commission.view`, `commission.rule_edit`, `commission.approve` | finance, payroll |
| Payroll | `payroll.prepare`, `payroll.approve`, `payroll.lock`, `payroll.export` | payroll, finance, boss |
| Reports | `reports.revenue`, `reports.pnl`, `reports.audit`, `reports.gst` | manager, finance, boss |
| Settings | `settings.stores`, `settings.users`, `settings.rules` | admin, finance |
| Admin | `admin.users`, `admin.coupons`, `admin.gifts`, `admin.mrrj_sync` | super admin, finance |

Rule: page visibility is derived from effective permission keys, not from role
name alone.

## 2. Role / Template Matrix

| Module | super_admin / owner | area_manager | store_manager | cashier | staff | hr | payroll_admin | accountant |
|---|---|---|---|---|---|---|---|---|
| Dashboard | all | scoped | scoped | scoped | own | scoped HR widgets | payroll widgets | finance widgets |
| Appointments | all | scoped RW | scoped RW | scoped RW | own R | R | R | R |
| POS/orders | all | scoped RW | scoped RW | scoped RW | own commission R | R | R | scoped finance R |
| Customer profile | all | scoped RW | scoped RW | scoped RW | POS lookup only | R | R | R |
| Card adjustment | all | approve | approve scoped | no | no | no | no | approve finance |
| Staff profile | all | scoped RW | scoped limited | no | own R | scoped RW | payroll RW | finance R |
| Work pass | all | scoped R | scoped R | no | no | scoped RW | RW | R |
| Attendance | all | scoped RW | scoped RW | POS clock only | own clock/R | scoped RW | RW | R |
| Commission rules | all | R | R | no | no | no | RW | R |
| Commission entries | all | scoped approve | scoped approve | no | own R | R | RW | R |
| Payroll run | all | R | no | no | own payslip R | no | RW prepare | R/export |
| Payroll approve/lock | yes | no | no | no | no | no | prepare only | no |
| Settings/users | all | limited | no | no | no | no | no | no |
| Reports/revenue | all | scoped | scoped | no | no | no | payroll only | all finance |
| Reports/audit | all | scoped | scoped ops | no | no | HR audit | payroll audit | finance audit |

Legend: `R` read, `RW` read/write.

## 3. Field-Level Restrictions

Sensitive staff fields:

- `nric_fin_last4`, bank fields, pass numbers, salary, CPF status, levy details.
- Visible to owner, payroll_admin, accountant.
- Store manager can see pass expiry/status but not full compensation fields.

Sensitive customer fields:

- phone, notes, card balance.
- Visible to operational users with store access.
- Customer notes marked `private` are manager and above.

Sensitive payroll fields:

- `basic_salary_cents`, `gross_pay_cents`, `net_pay_cents`, CPF/SDL/levy calculations.
- Staff can see own locked/paid payslip only.

## 4. Audit Actions

Always audit:

- `auth.login_failed`, `auth.login_success`, `auth.password_reset`, `auth.role_changed`.
- `appointment.create`, `appointment.update`, `appointment.cancel`, `appointment.override_conflict`.
- `order.create`, `order.update`, `order.close`, `order.void`, `order.refund`.
- `payment.create`, `payment.void`.
- `card.issue`, `card.topup`, `card.spend`, `card.adjust`, `card.refund`.
- `customer.merge`, `customer.update_sensitive`.
- `staff.create`, `staff.update_sensitive`, `staff.deactivate`.
- `work_pass.create`, `work_pass.update`, `employment_terms.create`.
- `attendance.clock`, `attendance.fix`, `attendance.approve_ot`, `leave.approve`.
- `commission.rule_change`, `commission.recalculate`, `commission.approve`.
- `payroll.create_run`, `payroll.recalculate`, `payroll.adjust`, `payroll.approve`, `payroll.lock`, `payroll.mark_paid`.
- `settings.change`.

## 5. Audit Payload

Every audit row should include:

```text
actor_user_id
actor_role
actor_ip
action
subject_type
subject_id
entity_id
store_id
old_json
new_json
reason
request_id
occurred_at
```

Payload rules:

- Mask full NRIC/FIN, bank account, raw password, tokens.
- Keep before/after snapshots small; include changed fields, not entire huge records.
- `reason` is required for overrides, voids, refunds, card adjustments, payroll adjustments and attendance fixes.

## 6. Approval Rules

Refund:

- Cashier can request.
- Store manager or above approves.
- Refund over configured threshold requires owner/accountant.

Card adjustment:

- Store manager or above.
- Reason required.
- Negative adjustment over threshold requires owner/accountant.

Attendance fix:

- Store manager or payroll_admin.
- Cannot edit raw `attendance_logs`; create void/fix audit and recompute `attendance_days`.

Payroll:

- Payroll_admin prepares/recalculates.
- Owner approves and locks.
- Accountant can export but not change payroll unless also payroll_admin.

Commission:

- Rules changed by owner/payroll_admin only.
- Entries can be recalculated only for open payroll periods.
- Locked payroll period corrections go into next period as `payroll_adjustments`.

## 7. API Enforcement Checklist

Every mutating API endpoint must:

1. Read session user.
2. Check role.
3. Check store/entity scope.
4. Validate input.
5. Write business row in transaction where D1 supports it.
6. Write audit row.
7. Return updated snapshot.

Every report API must:

1. Apply store scope before aggregation.
2. Reject empty scope unless owner.
3. Mask fields according to role.
4. Include `filters_json` in exports.
