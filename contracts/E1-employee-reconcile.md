# E1 · Employee Reconciliation

> **谁做**:Codex · 1-2h · later execution
> **依赖**:CF1
> **为啥**:现有员工主数据只覆盖 1 店，C4/C8 再往前做会把 ghost 员工当真。

## Goal

- 扫全量 orders dump，把每店真实出现过的 operator / cashier / stylist 名字拉齐
- 交叉核对 `emp_employees` 里 277 行 ghost 员工
- 产出可供前端/权限复用的每店确认 roster
- 顺手补 `emp_store_assignments`

## Input

1. `/mnt/c/Users/LEONARD/Desktop/salon-system/03-data/orders/*.jsonl`
2. `emp_employees`
3. `org_stores`

## 要做

1. 扫 `orders/*.jsonl`，按 store 收集所有 distinct `operationEmployeeName` / `createByEmployeeName` / `serviceEmployeeName`
2. 与 `emp_employees` 中 277 行 ghost 交叉比对，排除明显占位(`店长` / `1` / `0` / `admin`)
3. 生成 `docs/EMPLOYEES-ROSTER.md`
4. 对已验证员工更新 `emp_employees.needs_review=0`
5. 依据每个 `(employee, store)` 的 first-seen / last-seen 填 `emp_store_assignments`

## 规则

- confirmed stylist 的 last-seen cutoff = 最近 2 个月
- ghost 员工只要被 orders 历史稳定指向，可晋升为 verified
- 占位名只保留在历史痕迹里，不进 confirmed roster
- roster 必须按店输出，给 C4 fixture / C8 seed 复用

## Deliverables

- `docs/EMPLOYEES-ROSTER.md`
- `emp_employees.needs_review` 批量回写
- `emp_store_assignments` 新增历史记录

## 验收

1. `docs/EMPLOYEES-ROSTER.md` 存在，且每家 active store 都有 > 3 个 confirmed stylists
2. `SELECT count(*) FROM emp_employees WHERE needs_review=0 > 60`
3. `SELECT count(*) FROM emp_store_assignments > 200`
4. C4 + C8 在 E1 完成前 **不得 fire**

## 非目标

- 不补完整 HR 人事档案
- 不猜测身份证 / 国籍 / 工签
- 不处理 payroll
