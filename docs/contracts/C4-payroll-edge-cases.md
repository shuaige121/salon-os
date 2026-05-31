# 合同 C4 · CPF 低薪过渡档 + 超额扣款 carry-forward

## 必读环境(fresh agent 先照这做)
- 仓库(canonical):`/mnt/d/claude-code-cli/wsl/projects/salon-os`,后端全在 `api/src/lean/routes.ts`。先读 `docs/HANDOFF.md` 与 `docs/SG-PAYROLL-COMPLIANCE.md` **§1.1(CPF 低薪过渡)**。
- 运行栈 leonardpc;部署/Miniflare 写可见性/FK/CHECK 注意见 HANDOFF §2、§3。**payroll_runs/items 有 `gross_cents >= 0` CHECK**(gross 不能负)。测试账号 `owner` / `Salonosg-2026`。
- ⚠️ 这是**动钱逻辑**:必造真实数据(底薪+调整)跑 payroll/recalc 验证,别只看 typecheck。验证 `cd api && npx tsc --noEmit` 干净。

## 目标
补两个已知缺口(`SG-PAYROLL-COMPLIANCE.md` 未实现清单里):
1. **CPF 低薪过渡档**($50–$750 月薪的部分缴交,现 `calcCpf` 只处理 >$750 全额档)。
2. **超额扣款 carry-forward**(单月扣款 > 应发时,现 clamp gross/net 到 0、deduction 如实记,但未把未回收差额结转下月)。

## 现状(要改的点)
- `calcCpf(gross, cpfStatus, dob, applyCeiling)`(routes.ts,常量 `CPF_OW_CEILING_CENTS=800000`、`CPF_TABLE1/2/3`):现仅 >$750 全额费率;缺低薪档。
- `buildPayrollItems`:`gross = Math.max(0, basic+comm+adjTotal)`、`net = Math.max(0, gross - cpf.employee)`、CPF 附加基数/SDL 基数已 `Math.max(0,...)`。超额扣款现被 clamp,差额无结转。`payroll_adjustments` 有 `status('pending','approved','rejected','applied','voided')`、`cpf_applicable`、`sdl_applicable`。

## 步骤
### 1. CPF 低薪过渡档(来自 SG-PAYROLL-COMPLIANCE.md §1.1,**只用文档已确认值**)
- 月薪(TW)分档:`≤$50` 不缴;`>$50–$500` 仅雇主按全 Total% 缴、雇员 Nil;`>$500–$750` 雇员份额 = 系数×(TW−$500)(公民 ≤55 系数 0.6,其余年龄/身份系数见文档/CPF 官方表);`>$750` 现有全额档不变。
- 在 `calcCpf` 入口按 `gross`(用 OW 月薪口径)选档;雇主额仍按全 Total%(低薪档雇主不打折)。注意取整规则不变(总额 round 到元、雇员 floor、雇主=总−雇员)。
- 系数表放 `manual_current_cpf` 的 rules_json 可配;⚠️ 非 ≤55 公民的系数若文档未列全,从 cpf.gov.sg 确认或留 TODO,别编。

### 2. 超额扣款 carry-forward
- 设计:当某员工 `basic+comm+adjTotal < 0`(扣款超过应发),把未回收差额 `shortfall = -(basic+comm+adjTotal)` 记下,下个 period 的 run 自动作为一条 `deduction` 调整(或新表 `payroll_deduction_carry`)带入。
- 推荐最小实现:新建表 `payroll_deduction_carry(id, staff_id, entity_id, period_end, shortfall_cents, status('open','applied'), created_at)`(进 `schema.sql`,注意 FK);`buildPayrollItems` 检测 shortfall>0 时写一条 open 记录;下次 run 时把该员工 open 的 carry 作为负调整计入并标 applied。
- gross 仍 clamp 0(schema 不允许负);carry 让差额**不丢**,在下月回收。

## 文件
- `api/src/lean/routes.ts`(`calcCpf` + `buildPayrollItems`)。
- `api/db/schema.sql`(若加 carry 表)+ `api/db/seed.lean.sql`(若 CPF 系数入 seed)。schema 改了要同步 leonardpc 并对**已有 live 库**补建表(停 api → sqlite3 建表 → start)。

## 验证(真机带数据)
- 低薪档:建底薪 $300/$600/$700/$900 各一员工(citizen ≤55,给 DOB),跑 payroll → 核 CPF:$300=0、$600=仅雇主、$700=雇员 0.6×($700−$500)=$120 雇员档、$900=全额。手算对照。
- carry-forward:某员工底薪 $2000 + 调整 −$2500 → 本月 net 0 + 写 carry $500 open;下月 run → 该 $500 作为负调整计入、carry 标 applied。
- 清理测试数据。

## 禁区 / 反幻觉
- CPF 系数/档位是规管数字:只用 SG-PAYROLL-COMPLIANCE.md 已确认或 cpf.gov.sg 重新确认的;缺的留可配 + TODO,别编。
- 不破坏现有 >$750 全额档(已验证 PR year2=24%、$8000 ceiling=公民$9000→$2960)。不让 gross 变负(撞 CHECK)。不 revert 别人改动。

## 完成标志
typecheck 干净 + 低薪档/carry 真机验证通过;`SG-PAYROLL-COMPLIANCE.md` 未实现清单移除这两项。
