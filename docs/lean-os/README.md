# Lean Salon OS Spec

> New source of truth for the simplified internal multi-store system.
> This replaces the platform-style plan for future work. Keep features direct.

## Product Boundary

Salon OS is an internal operating system for Joe's Singapore salon group:

- Multi-store POS, payments, member cards, appointments.
- Staff profile, work pass, shifts, clock-in/out, leave, payroll.
- Commission, CPF, SDL, foreign worker levy, payroll snapshots.
- Audit logs for money, customer balance, appointment, staff and payroll changes.
- Reports for store, group, staff, payroll, GST and audit.

It is not a public SaaS product. There is one group. Store and entity scoping are
business controls, not a generic multi-tenant platform.

## Design Rules

- One Cloudflare D1 database. Every operational row that belongs to a store has `store_id`.
- Legal/company reporting rows also carry `entity_id` where relevant.
- Money is always integer cents. No float money in database or API.
- Time is stored as ISO UTC. UI renders Singapore time.
- Raw facts and calculated snapshots are separate.
- Payroll, commission, CPF, SDL and levy calculations must snapshot the rule version used.
- Audit is append-only. Do not update or delete audit rows.
- Old data import is a one-time/admin tool, not a product module.

## Roles

- `owner`: all stores, all settings, payroll approval, audit access.
- `area_manager`: multiple stores, operations, staff, appointments, POS, reports.
- `store_manager`: assigned stores only, operations, staff attendance, daily reports.
- `cashier`: assigned stores, appointments, POS, customer lookup, bills.
- `staff`: own appointments, own clock, own commission/payroll view.
- `payroll_admin`: payroll, statutory settings, staff employment, audit for payroll.
- `accountant`: payments, reports, GST, payroll exports, audit view.

Store access is always checked by `user_store_access`.

## Spec Files

- [01-database.md](./01-database.md): target D1 schema and all logical fields.
- [02-formulas.md](./02-formulas.md): order, appointment, attendance, commission, payroll, CPF, SDL and levy formulas.
- [03-pages.md](./03-pages.md): target pages, fields, buttons, links, APIs and permissions.
- [04-permissions-audit.md](./04-permissions-audit.md): role matrix and audit requirements.
- [05-page-sop-flows.md](./05-page-sop-flows.md): current page index, employee SOP and business workflows.
- [06-design-agent-brief.md](./06-design-agent-brief.md): required fields, page actions and design-agent constraints.
- [07-frontend-design-agent-prompt.md](./07-frontend-design-agent-prompt.md): short prompt for Claude `frontend-design` or other design agents.
- [08-frontend-design-plan.md](./08-frontend-design-plan.md): design-agent output and implementation review direction.
- [09-page-map.md](./09-page-map.md): all current web pages, links/redirects and data/API dependencies.
- [10-page-map-diagrams.md](./10-page-map-diagrams.md): Mermaid diagrams for system overview, flow and 98-page tree.
- [11-feature-modules-v1.md](./11-feature-modules-v1.md): business feature modules, permissions, formulas and MVP order.
- [12-pos-desktop-runtime.md](./12-pos-desktop-runtime.md): POS desktop runtime for Windows/macOS/Linux, device bridge, autostart and clocking model.
- [13-store-rule-overrides.md](./13-store-rule-overrides.md): store/entity/item-specific GST, pricing, commission, payment and payroll rule overrides.
- [14-pos-accounting-commission-flow.md](./14-pos-accounting-commission-flow.md): POS sale/top-up/package GST, liability and commission flow.
- [15-reconciliation-invoice.md](./15-reconciliation-invoice.md): automatic reconciliation, mismatch alerts and invoice preparation.
- [16-staff-onboarding-contract.md](./16-staff-onboarding-contract.md): staff onboarding, salary terms and automated contract generation.
- [17-pos-money-ledger.md](./17-pos-money-ledger.md): POS money ledger, settlement, member value lots, package conversion and refund basis.
- [page-map-cn.html](./page-map-cn.html): Chinese visual HTML page map for browser viewing.
- [sop-cn.html](./sop-cn.html): Chinese employee daily SOP, customer consultation flow and page usage.
- [flow-tree-cn.html](./flow-tree-cn.html): Chinese root/tree-style end-to-end business flow diagrams.
- [schema.sql](./schema.sql): executable target D1/SQLite schema contract.
- [schema-alignment.md](./schema-alignment.md): current schema to lean schema mapping.
- [page-contracts.yaml](./page-contracts.yaml): machine-readable page contracts.
- [api-contracts.yaml](./api-contracts.yaml): machine-readable API contracts.

Basic structural check:

```bash
node docs/lean-os/validate-contracts.mjs
sqlite3 :memory: < docs/lean-os/schema.sql
sqlite3 :memory: ".read api/db/schema.sql" ".read api/db/seed.lean.sql" "SELECT COUNT(*) FROM users;"
```

Remote D1 apply after Wrangler auth is valid:

```bash
pnpm -C api d1:apply:lean
```

## Excluded From MVP

- WebAuthn/passkeys. Use password + secure JWT cookie first.
- Public online booking with payment. Start with internal appointment entry.
- WhatsApp automation, complaint SLA automation, generic marketing automation.
- Event sourcing, accounting ledger engine, generic workflow engine.
- Generic tenant/RLS framework.
- R2 ingest platform as an end-user feature.

## Official Rule Sources

Payroll statutory rules change. Treat these as sources to re-check before rule
updates or production payroll release:

- CPF contribution eligibility and rates: https://www.cpf.gov.sg/employer/employer-obligations/who-should-receive-cpf-contributions
- CPF 2026 rate table PDF: https://www.cpf.gov.sg/content/dam/web/employer/employer-obligations/documents/CPFcontributionratesfrom1Jan2026.pdf
- SPR CPF status handling: https://www.cpf.gov.sg/service/article/do-i-need-to-pay-cpf-contributions-for-my-foreign-employee-who-has-recently-obtained-singapore-permanent-residence-status
- Services Work Permit quota and levy: https://www.mom.gov.sg/passes-and-permits/work-permit-for-foreign-worker/sector-specific-rules/services-sector-requirements
- S Pass quota and levy: https://www.mom.gov.sg/passes-and-permits/s-pass/quota-and-levy/levy-and-quota-requirements
- SDL: https://www.gobusiness.gov.sg/about-skills-development-levy
