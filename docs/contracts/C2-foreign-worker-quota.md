# 合同 C2 · 外劳 quota / LQS 本地工计法 自动校验 + 超配预警

## 必读环境(fresh agent 先照这做)
- 仓库(canonical):`/mnt/d/claude-code-cli/wsl/projects/salon-os`,后端全在 `api/src/lean/routes.ts`。先读 `docs/HANDOFF.md` 与 `docs/SG-PAYROLL-COMPLIANCE.md` **§1.4(quota+LQS)**。
- 运行栈 leonardpc(`ssh leopc`)`~/salon-run`;部署 API + Miniflare 写可见性 + FK 注意事项见 HANDOFF §2、§3。测试账号 `owner` / `Salonosg-2026`。
- 验证:`cd api && npx tsc --noEmit` 干净。改前 `git status`。

## 目标
系统现在会算 levy 分档,但**不校验外劳配额**。本合同加:按 entity 算**本地工数(LQS 计法)→ 可雇外劳上限**,与实际外劳数比对,**超配/接近上限预警**。

## 现状(可复用)
- `computeEntityLevyTiers`(routes.ts)已经在按 entity 统计「总员工」和「levy-liable 外劳(active WP/SP)」——可借它的 JOIN 写法(staff → primary_store → stores.entity_id)。
- `SG-PAYROLL-COMPLIANCE.md §1.4` 已有官方规则(⚠️ 标注的需复核):
  - 服务业 DRC(WP+SP 合计)= 总劳动力 **35%**;S Pass sub-DRC = **10%**。
  - 可雇外劳总上限 = `floor(LQS_count × 0.538462)`;总劳动力 = `LQS_count + WP + SP`(不含 EP)。
  - **LQS 本地工计数(至 2026-06-30)**:月薪 ≥$1,600 计 **1.0**;≥$800 且 <$1,600 计 **0.5**;<$800 不计。**2026-07-01 起全职 LQS $1,600 → $1,800**(半计门槛 ⚠️ 待复核)。

## 步骤
1. 加 `GET /api/payroll/quota?entity_id=`,返回:
   - `local_qualifying_count`(按 LQS 计法,用 `staff_employment_terms.basic_salary_cents` 近似月薪;≥门槛 1.0、半档 0.5、低于不计;**按 period/当前日期选 $1,600 还是 $1,800 门槛**)。
   - `max_foreign_allowed = floor(local_qualifying_count × 0.538462)`、`max_s_pass = floor(10% × total_workforce)`。
   - `current_wp`、`current_sp`、`current_total_foreign`、`over_quota`(bool)、`headroom`。
   - guard `owner/payroll_admin/accountant/area_manager`,非 owner 限本 entity(`isGlobalStoreUser`/`user.entityIds`)。
2. (可选)把超配预警并进 `GET /api/payroll/readiness`(多一条 entity 级提示)。
3. LQS 门槛、DRC、0.538462 这些数字放 `payroll_rule_versions` 的 rules_json(新 `rule_type` 或复用),**可配**,默认用 SG-PAYROLL-COMPLIANCE.md 的已确认值;⚠️ 项注释标“待官方复核”。

## 文件
- `api/src/lean/routes.ts`(payroll 域内)。
- 可能 `api/db/seed.lean.sql` 加一条 quota 规则 seed(若用 payroll_rule_versions 存阈值,注意 `rule_type` CHECK 允许值 + FK)。

## 验证
- 造数据:某 entity 建 N 个本地工(`staff_employment_terms` 不同底薪跨 $800/$1,600 门槛)+ M 个外劳(`staff_work_passes` wp/sp active),停 api 写(Miniflare 可见性)。
- `curl owner /api/payroll/quota?entity_id=...` → 手算核对 local_qualifying_count、max_foreign、over_quota。覆盖「刚好门槛」「半计」「超配」几种。清理。

## 禁区 / 反幻觉
- LQS/DRC/系数是规管数字:只用 SG-PAYROLL-COMPLIANCE.md 已确认的或从 mom.gov.sg 重新确认的;**⚠️ 项(2026-07-01 半计门槛、NTS sub-DRC 等)别擅自写死**,留可配 + TODO。
- 不改 levy/CPF 计算逻辑。不 revert 别人改动。

## 完成标志
端点 typecheck 干净 + 真机配额数字正确;阈值可配;`SG-PAYROLL-COMPLIANCE.md` 更新“quota/LQS 自动校验”状态。
