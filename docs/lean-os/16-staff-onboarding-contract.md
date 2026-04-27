# Staff Onboarding and Contract

Purpose: staff salary terms should be captured at hiring/signing time, not
invented during payroll. Contract generation can be automated because most
contracts share the same structure.

## 1. Core Rule

When a person joins the company, HR/admin uses an onboarding page to add the
person into Salon OS and create the first employment term.

The signed/approved employment term becomes payroll source of truth:

- Basic salary.
- Hourly/daily rate.
- OT multiplier.
- CPF status.
- SDL exemption.
- Annual leave.
- Work pass info.
- Effective date.

Payroll later reads `staff_employment_terms`; it should not ask finance to
manually re-enter base salary for every run.

## 2. Target Pages

Recommended target pages:

- `/staff/new`: staff onboarding wizard.
- `/staff/:id/terms/new`: add new employment term.
- `/staff/:id/work-passes/new`: add work pass.
- `/staff/:id/contracts`: generated contract documents.

Current pages:

- `/staff`
- `/staff/:id`
- `/settings/staff-costs`
- `/settings/cpf`
- `/settings/payroll`

## 3. Onboarding Flow

1. HR/admin opens `/staff/new`.
2. Enter personal profile:
   - preferred name
   - legal name
   - phone
   - email
   - nationality
   - residency status
   - NRIC/FIN last 4
   - bank last 4
   - primary store
3. Select employment template:
   - full-time monthly salary
   - part-time hourly
   - daily-rated
   - commission-heavy staff
   - trainee/probation
4. Enter employment terms:
   - basic salary
   - hourly rate
   - daily rate
   - standard weekly hours
   - OT multiplier
   - annual leave days
   - CPF status
   - cost center
   - quota generated/consumed units for owner cost allocation
   - effective from
5. Enter work pass if foreigner:
   - pass type: WP/SP/EP/other
   - pass last 4
   - sector
   - levy type
   - skill tier
   - issued date
   - expiry date
   - fixed monthly salary
6. Assign store(s).
7. Generate contract draft.
8. Review and sign/upload signed copy.
9. Create login account if needed.
10. System writes staff, terms, work pass, assignments and audit.

## 4. Data Written

Existing tables:

- `staff`
- `staff_employment_terms`
- `staff_work_passes`
- `staff_store_assignments`
- `users`
- `user_roles`
- `user_store_access`
- `audit_logs`

Contract document target:

```sql
staff_contracts (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  employment_term_id TEXT NOT NULL,
  contract_template_id TEXT,
  status TEXT NOT NULL, -- draft | sent | signed | voided
  language TEXT NOT NULL DEFAULT 'en',
  contract_no TEXT,
  generated_file_key TEXT,
  signed_file_key TEXT,
  signed_at TEXT,
  voided_at TEXT,
  void_reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

contract_templates (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  employment_type TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  template_body TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

If file storage is needed, generated/signed PDFs can be stored in R2 and
referenced by `generated_file_key` / `signed_file_key`.

## 5. Configurable Contract Fields

Most contracts can be generated from template + staff terms.

| Field | Source |
|---|---|
| Employee legal name | `staff.legal_name` |
| Preferred name | `staff.preferred_name` |
| Nationality | `staff.nationality` |
| NRIC/FIN last 4 | `staff.nric_fin_last4` |
| Employer legal entity | `entities.legal_name` |
| UEN | `entities.uen` |
| Job title / role | `staff_store_assignments.role_title` |
| Primary store | `stores.display_name` |
| Employment type | `staff_employment_terms.employment_type` |
| Pay type | `staff_employment_terms.pay_type` |
| Basic salary | `staff_employment_terms.basic_salary_cents` |
| Hourly rate | `staff_employment_terms.hourly_rate_cents` |
| Daily rate | `staff_employment_terms.daily_rate_cents` |
| OT multiplier | `staff_employment_terms.ot_multiplier_bps` |
| Weekly hours | `staff_employment_terms.standard_hours_per_week` |
| Annual leave | `staff_employment_terms.annual_leave_days` |
| CPF status | `staff_employment_terms.cpf_status` |
| Cost center | `staff_employment_terms.cost_center` |
| Quota generated units | `staff_employment_terms.quota_generated_units_bps` |
| Quota consumed units | `staff_employment_terms.quota_consumed_units_bps` |
| Effective date | `staff_employment_terms.effective_from` |
| Work pass type | `staff_work_passes.pass_type` |
| Work pass expiry | `staff_work_passes.expires_at` |
| Fixed monthly salary for pass | `staff_work_passes.fixed_monthly_salary_cents` |

## 6. Payroll Link

Payroll run uses the active term by period:

```text
active_term =
  staff_employment_terms
  where staff_id = staff.id
  and effective_from <= payroll.period_end
  and (effective_to is null or effective_to >= payroll.period_start)
```

Rules:

- If salary changes, create a new `staff_employment_terms` row.
- Do not edit historical term used by locked payroll.
- Contract/term effective date decides payroll base.
- Payroll item snapshots `basic_pay_cents`, hourly rate derived values and
  statutory calculation JSON.
- Boss actual staff cost snapshots quota credit/consumption and other internal
  cost allocation JSON. It is owner reporting only and does not change net pay.

## 7. Automation Opportunities

Automatable:

- Contract draft generation.
- Standard employment clause insertion.
- Salary/leave/hours merge fields.
- Work pass expiry reminders.
- Probation end reminders.
- Missing bank/pass/contact warnings.
- Create user login from staff profile.
- Assign default staff role and own-store access.

Still requires human review:

- Salary amount.
- Work pass details.
- Legal name/ID correctness.
- Signed contract approval.
- Unusual clauses.

## 8. Permissions

- Super admin/owner: all.
- HR: create/edit staff, terms, work pass, contracts if permission enabled.
- Finance/payroll: view salary terms and payroll-related fields.
- Manager: view scoped staff profile and pass expiry, not full salary unless
  explicitly allowed.
- Staff: own limited profile and signed contract/payslip when enabled.

All sensitive changes require audit:

- Staff creation.
- Salary term creation/change.
- Work pass creation/change.
- Contract generated/signed/voided.
- User account creation.
