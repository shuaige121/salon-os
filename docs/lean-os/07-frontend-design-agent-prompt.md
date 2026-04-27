# Frontend Design Agent Prompt

Use this prompt with Claude official `frontend-design` skill or any UI design
agent. The source contract is `06-design-agent-brief.md`; this file is the
short operational prompt.

```text
Use the frontend-design skill.

You are designing Salon OS, an internal Singapore multi-store salon operating
system. This is not generic SaaS. The visual style may be distinctive, but the
business contract is mandatory.

Hard constraints:
- Use `docs/lean-os/06-design-agent-brief.md` as the non-negotiable source.
- Do not remove required fields, actions, permissions, links or audit prompts.
- Do not invent unsupported database fields. If a metric is derived, state its
  source fields.
- Every store-bound page must show store scope or a store selector.
- Money displays are SGD; API/database values are cents.
- Percent/rates display as percentage; API/database values are basis points.
- Time displays in Asia/Singapore.
- Destructive/financial/manual override actions require confirmation, reason
  and audit hint.
- Do not expose MRRJ credentials or any server secret in UI.

Required product areas:
- Multi-store dashboard.
- POS/cashier, bills, refunds/voids, member cards, value lots, package unit
  cost basis and payment settlement snapshots.
- Customer/member profiles and appointments.
- Staff profile, work pass, WP/SP/EP, nationality, CPF status, salary terms.
- Attendance, clock fixes, OT/unpaid leave approvals.
- Commission rules, commission entries, recalculation, approval.
- Payroll runs, payslips, CPF, SDL, foreign worker levy, company cost, boss
  actual staff cost.
- Reports: revenue, P&L, staff, payroll, GST, CPF, IR8A, audit.
- Settings: stores, entities, users/roles, services, card types, payment
  methods, opening hours, GST/CPF/payroll/staff costs/thresholds.
- Admin: coupon, gift, users, MRRJ sync status and dry-run controls.
- Staff mobile clock flow.

Design output requested:
1. A clear visual direction that avoids generic purple/white SaaS.
2. Global shell layout and reusable components.
3. Page cluster layouts with mandatory modules and actions preserved.
4. Mobile behavior for cashier and staff clock.
5. Review checklist that implementation must pass.

Recommended aesthetic:
"Operations command ledger" for a real salon group: dense but calm, strong
store/date/role context, deliberate financial/payroll actions, thumb-first
staff mobile flows, status strips, ledger rows, exception cards, drilldown
panels. Use color for status/risk, not decoration.
```
