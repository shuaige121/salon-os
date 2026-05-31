# 合同 C1 · IR8A 年度收入 + IRAS Auto-Inclusion(AIS)文件导出

## 必读环境(fresh agent 先照这做)
- 仓库(canonical, 单一真相):`/mnt/d/claude-code-cli/wsl/projects/salon-os`。后端**全在单文件** `api/src/lean/routes.ts`(~3300 行)。先读 `docs/HANDOFF.md` 与 `docs/SG-PAYROLL-COMPLIANCE.md`。
- 运行栈在 leonardpc(`ssh leopc`)`~/salon-run`。部署 API:`ssh leopc 'cat > ~/salon-run/api/src/lean/routes.ts' < <canonical 路径>` 再 `ssh leopc 'systemctl --user restart salon-api'`(端口 8787)。
- **Miniflare 写可见性**:改 D1 数据/schema 必须 `systemctl --user stop salon-api` → `sqlite3 <db>` 写 → `start`。库:`find ~/salon-run/api/.wrangler/state -path '*D1DatabaseObject*' -name '*.sqlite' ! -name 'metadata*'|head -1`。
- **PRAGMA foreign_keys=ON**:新 INSERT 的 FK 字段须指向已存在行。测试账号 `owner` / `Salonosg-2026`。
- 验证:`cd api && npx tsc --noEmit` 干净(忽略 routes.ts L73x/74x 预存 customer-login 报错)。改前 `git status`,别 revert 别人改动。

## 目标
让 HR 一键拿到 **IR8A 年度员工收入**,并导出可上传 **IRAS Auto-Inclusion Scheme(AIS)** 的文件。截止:次年 **3 月 1 日**。

## 现状(可复用)
- `payroll_items` 表已有每个 run 每员工的 `gross_pay_cents / employee_cpf_cents / employer_cpf_cents / sdl_cents / foreign_worker_levy_cents / allowance_cents / bonus_cents / deduction_cents`。IR8A 是**年度聚合**(把一年内该员工所有 run 的项加总)。
- 已有 `GET /api/payroll/runs/:id/statutory`(单 run 的 CPF/levy/SDL 摘要 + IR8A 截止日占位),参考其 scope 校验写法(`payrollRunScope` / `isGlobalStoreUser` / `user.entityIds`)。
- 已有 `GET /api/reports/ir8a`(routes.ts L~696,旧的合规报表聚合)——核对它现有口径,别重复造,能扩就扩。

## 步骤
1. 加 `GET /api/payroll/ir8a?entity_id=&year=`:按 entity + 年份聚合每员工(JOIN staff 取姓名/身份证号字段),输出 IR8A 关键栏:受雇入息(employment income = gross 合计)、津贴/花红(allowance/bonus 合计)、雇员 CPF 合计、雇主 CPF(供参考)。guard: `owner/payroll_admin/accountant`,非 owner 限本 entity。
2. 加导出:`GET /api/payroll/ir8a/export?entity_id=&year=&format=csv` 先出**带表头的 CSV**(每员工一行)。**AIS 官方文件格式(固定栏位/校验文件)必须先从 iras.gov.sg 的 “Auto-Inclusion Scheme File Format / Validation and Submission Application” 页核实真实栏位定义**——别凭空编栏位顺序;查不到就只出 CSV 并在响应里标注 `ais_format: "TODO: confirm IRAS AIS layout"`。
3. 把 `/statutory` 端点 ir8a 段的 `note` 指向新端点。

## 文件
- `api/src/lean/routes.ts`(在 `registerCommissionPayroll` 域内,payroll 端点附近加)。
- 可能需读 `api/db/schema.sql` 确认 staff 的身份标识字段(NRIC/FIN)是否存在;**没有就别编**,标注缺字段。

## 验证
- 造数据:给某 entity 几个员工建 `staff_employment_terms` + 跑 2~3 个不同月份的 payroll run(参考 HANDOFF §6 真机冒烟套路,停 api 写数据)。
- `curl owner /api/payroll/ir8a?entity_id=ent_new_gen_03&year=2026` → 每员工年度合计 = 各 run 之和(手算核对)。
- CSV 导出能下载、栏位齐、数字对。清理测试数据。

## 禁区 / 反幻觉
- **绝不编造 IRAS AIS 文件的栏位布局/代码**;只用从 iras.gov.sg 官方页确认的,或退化为 CSV + 明确 TODO。
- 不改动 CPF/levy/SDL 的计算逻辑(那些已验证)。
- 不 revert 别人改动;改前 git status。

## 完成标志
新端点 typecheck 干净 + 真机聚合数字正确 + CSV 可导出;`/statutory` ir8a 段指向新端点;在 `docs/SG-PAYROLL-COMPLIANCE.md` 把“IR8A AIS 文件导出”从未实现清单移除或更新状态。
