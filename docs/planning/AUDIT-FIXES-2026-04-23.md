# Audit Fixes — 2026-04-23

## 1. Docs cold-start fix

- Updated `contracts/README.md`
- Cold-start checklist now requires 7 reads
- Added known data quirks block for ghost employees, skipped closed-store orders, provisional GST, complaint SLA config, and `legacy_operator_name="店长"`
- Commit: `cb506df` (`docs: strengthen contracts/README cold-start + known data quirks`)

## 2. Schema v1.1 patch

- Added `api/db/migrations/0002_v1_1_patch.sql`
- Updated `api/db/schema.sql` to match v1.1 on clean install
- Applied migration remotely to D1 `sg`
- Verified row counts unchanged for `sys_users`, `sys_user_roles`, `cst_complaints` (all remained `0`)
- Commit: `ba52bc5` (`db: schema v1.1 patch · FKs + multi-entity RBAC + transform_log + complaint enum`)

## 3. E1 contract

- Added `contracts/E1-employee-reconcile.md`
- Added E1 to `02-TODO-ALL.md`
- Added E1 to `contracts/README.md` as blocker before C4 / C8
- Commit: `6d0fc08` (`contracts: add E1 employee reconciliation (blocker before C4/C8)`)

## 4. Contract consistency fixes

- Patched C3 complaint SLA wording to settings-driven
- Patched C4 to depend on E1 and consume `docs/EMPLOYEES-ROSTER.md`
- Patched C5 GST/report acceptance + non-goal
- Patched C6 to depend on C8 `permissions.ts`
- Patched C8 JWT rotation / revocation / refresh-token rules + `permissions.ts` deliverable
- Commit: `2ac6d71` (`contracts: fix C3/C4/C5/C6/C8 scope/dep inconsistencies + permission SoT`)

## 5. R2 key layout + DATA-PIPELINE

- Updated `docs/DATA-PIPELINE.md` to `raw/pending/<table>/<YYYY-MM-DD>_<chunk>.jsonl`
- Documented post-ingest move to `raw/processed/`
- Marked `sys_transform_log` as live, not future
- Commit: `dc658b0` (`docs: align R2 key layout with CF0 ingest spec + sys_transform_log in-place`)

## 6. `seed_data.py` JSONL mode

- Added `--format sql|jsonl` to `migration/transform/seed_data.py` (default remains `sql`)
- Added JSONL chunk output to `out-jsonl/employees|customers|orders/<NNN>.jsonl`
- Added `migration/transform/upload_to_r2.sh`
- Verified Python syntax and shell syntax locally
- Commit: `9318896` (`migration: add JSONL output + R2 upload script for CF0 pipeline`)

## Judgment calls

- Desktop control files under `C:\\Users\\LEONARD\\Desktop\\salon-os\\` are not in the git worktree, so Sections 1 / 3 / 4 were edited in place and represented in repo history with empty marker commits.
- Cloudflare remote D1 rejected explicit `BEGIN TRANSACTION` in migration files via Wrangler, so the migration was adjusted to plain sequential statements.
- Existing complaint status `open` is migrated to `received` to match the new enum family.
