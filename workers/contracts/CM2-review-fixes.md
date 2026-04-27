# Contract CM2 · Codex Review Fixes (P0 + P1)

**执行方**: 后续 agent (Codex 或 Claude subagent)
**工期**: ~2 h (P0) · ~3 h 再多 (P1)
**依赖**: 3 个 scraper feature branch (AS1/AS2/AS3) 已 push 等 merge
**触发源**: Codex review 2026-04-22 (task `b4jtvt1fv`, output `/tmp/codex-review-last.txt`)

## 先决 · Merge scraper branches
```bash
cd ~/work/mrrj-migration
git checkout main
git merge --no-ff origin/feat/as1-members-orders    # members/orders + JSON body endpoints
git merge --no-ff origin/feat/as2-employees-attendance
git merge --no-ff origin/feat/as3-scraper-others    # enterprise-service 前缀
pnpm -F scraper typecheck && pnpm -F scraper dry    # 必须 0 错
git push origin main
```
冲突点可能在 `mrrj.ts` 的 `ENDPOINT_PATH / POST_ENDPOINTS / NON_PAGINATED / JSON_BODY_ENDPOINTS`（AS1/AS2/AS3 各加了一些）· 合并为并集。

## P0 (必改 · 不修就跑错)

### P0-1 · Export endpoint 少 `/export/` 前缀
- 文件: `scraper/src/mrrj.ts:72-83`
- 现状: `orders: "/consumeBillExport"` → 实际 POST 到 `/mrkj-store-app/storeApp/consumeBillExport` (404)
- 真实: `/mrkj-store-app/storeApp/export/consumeBillExport`（`export/` 子段）
- 注意: AS1 已发现 `orders` 真实是 `/mrkj-enterprise-service/enterpriseService/order/bill/costList` 不走 export · AS1 merge 后这条 P0 自动解决
- 待确认: `payments / refunds / products` 是否也走 export/ 下载类 · 或 enterprise-service 的 `order/bill/*` path （AS3 说 payments = `order/bill/buyMoneyMealList`, refunds = `order/bill/salesReturnList`, 都 enterprise-service）
- 保险: merge AS1+AS3 后 grep 仍带 `export` 前缀的 endpoint · 要么删要么加 `/export/` 前缀:

```bash
grep -n 'export' scraper/src/mrrj.ts
# 剩余真是下载/报表类 export (memberExport / consumeBillExport)
# 一律改成 `/mrkj-store-app/storeApp/export/<name>`
```

### P0-3 · orders ON CONFLICT 丢归属
- 文件: `scraper/src/consumer.ts:245-259` + `scraper/migrations/0001_init.sql:82`
- 现状:
  ```sql
  ON CONFLICT(order_sn) DO UPDATE SET
    amount_cents = excluded.amount_cents,
    payment_method = excluded.payment_method,
    items_json = excluded.items_json,
    is_refund = excluded.is_refund,
    raw_json = excluded.raw_json
  ```
- 漏更新: `type / store_id / member_id / employee_id / employee_assist / refund_ref_sn / create_time`
- 风险: 同一 order_sn 被 cron 再写时留旧归属
- 修: **ON CONFLICT 全列更新**（除了 PK + tenant_id + created_at）
- 同一修复模式也要应用到 `members / stores / employees` 的 ON CONFLICT

## P1 (早改 · 能跑但有坑)

### P1-JWT-1 · token-expired 业务 code 未处理
- `mrrj.ts:223-230 & 307-310`
- mrrjvip 可能 HTTP 200 + `{code != "0", message: "token expired"}` 表示过期
- 修: 在 `fetchEndpoint` 解析 parsed.code 后 · 若 code 匹配任一 `"401" | "-1" | "401001" | "A0001"` 或 message 含 `"token" | "登录" | "过期"` → `env.TOKENS.delete` + re-login + retry once（recursed flag 防死循环）

### P1-TENANT-1 · login 固定取 storeAndEnterpriseList[0]
- `mrrj.ts:165-176`
- 多企业账号 → 错 tenant
- 修: env 加 `MRRJ_ENTERPRISE_ID` secret（可选）· 若设则 find match · 否则用 [0] + warn log

### P1-QUEUE-1 · stores 被重复 enqueue 17 次
- `scraper/src/index.ts:42-73`
- `stores` endpoint 全局性 · 无需按 storeId 拆 · 但 `enqueueJobs` 在 storeIds.length=17 时给每店各生成 1 job
- 修: 加 `GLOBAL_ENDPOINTS = new Set(['stores', 'commissions'])` · 这类只 enqueue 一条 `storeId=""` 的 job

### P1-R2-1 · R2 key 无 runId/hour · 覆盖历史
- `consumer.ts:32-40` + `wrangler.toml`
- 现: `yyyy-mm-dd/endpoint/store.NNNN.jsonl`
- 每小时 cron 会覆盖
- 修: 改成 `yyyy-mm-dd/hourHH/endpoint/store.NNNN.jsonl` 或 `<runId>/endpoint/store.NNNN.jsonl`

### P1-API-CORS · 畸形 Origin 崩溃
- `api/src/index.ts:27-30`
- `new URL(origin)` 在非法 origin 时 throw
- 修: try/catch 包 `new URL()` · 非法返回默认 allow-origin

### P1-API-TENANT · API SQL 无 tenant scope
- `api/src/index.ts:93-188`
- 所有 SELECT 加 `WHERE tenant_id = ?`
- 从 API key mapping 出 tenant · 或 env `DEFAULT_TENANT_ID`

### P1-API-TS · `created_at` 格式比较错
- `api/src/index.ts:99-101`
- 修: `datetime('now','-24 hours')` → `strftime('%Y-%m-%dT%H:%M:%fZ','now','-24 hours')`

### P1-SEED-RETRY · seed 批失败无 retry
- `seed/import-existing.ts:204-208`
- 修: 指数退避 retry · 批失败二分拆 · 写 checkpoint

### P1-SEED-ORDER · seed 依赖 FK 未建
- `seed/import-existing.ts:147-164`
- 现状: 若 orders 先于 stores/members/employees 导入 · FK 失败
- 修: 加 `IMPORT_ORDER = ['stores','employees','members','orders']` 检查 · 或 schema 暂关 FK

### P1-BIZ-CNY · CNY bonus 统计全任期累加进 3y 成本
- `docs/BUSINESS-RULES.md:152-161 + 173-176`
- 老员工 2017 入职 → 累 9 个 CNY × $5000 = $45k → 加进 `est_3y_cost` 不合理（3 年才 3 个 CNY）
- 修: `v_employee_cny_bonus` 限制在 rolling 36 个月内

### P1-BIZ-WINDOW · profit3y 口径不齐
- `docs/BUSINESS-RULES.md:177-185`
- `serviceRevenue` 是 52 个月累计 · `estTotalCost3y` 是 36 个月估算
- 修: profit3y 定义改成 "按员工入职到今最新 36 个月" · SQL:
  ```sql
  service_revenue_36m = SUM(amount) WHERE create_time >= date('now','-3 years') AND employee_id=e.id
  ```

### P1-ATT-GPS · IndexedDB 30min 老 fix 不能直接 silent pass
- `docs/ATTENDANCE-DESIGN.md:147-153`
- 30min 老缓存可能员工已离店
- 修: 分级 · 浏览器 5min 内 fresh fix → silent pass · IDB 30min 老 fix 只用来预填 UI · 实际打卡时必须再 getCurrentPosition 一次

### P1-ATT-TOL · 100m 硬阈值误报
- `docs/ATTENDANCE-DESIGN.md:198-255`
- 停车场 / 室内 GPS 漂移常超 100m
- 修: 结合 `accuracy`:
  - distance ≤ 100m AND accuracy ≤ 50m → silent pass
  - 100 ≤ distance ≤ 200m AND accuracy ≤ 100m → silent pass (只进看板不 push)
  - 其他 → flagged + push

### P1-FIXTURE-1 · staff.ts 仍用旧 17.25% SGP 逻辑
- `salon-os/web/src/lib/fixtures/staff.ts:74-84`
- 没加 $692×8 / $692×2 默认 levy / CNY bonus
- 修: 对齐 `BUSINESS-RULES.md` 最终公式

### P1-FIXTURE-2 · reports.ts `levyCentsMonthly ?? 0`
- `salon-os/web/src/lib/fixtures/reports.ts:163-178`
- 默认 0 而不是 $692
- 修: `?? 69200` · EP/PR/SGP 显式 0

## P2 (优化 · 不紧)

- CORS 白名单收紧（不接受所有 `*.leonardchow.work`）
- orders cursor 改 `(create_time, order_sn)` 复合
- attendance index 加 tenant 前缀
- salon-os api placeholder CORS 收紧
- mock clock-in route 改确定性输入

## 验收

按 P0 · P1 · 每条打 ☑
```bash
pnpm -F scraper typecheck
pnpm -F scraper dry
pnpm -F api typecheck
pnpm -F api dry
pnpm -F seed typecheck
```
全绿 → commit · push · 主线 redeploy scraper + api · 触发一次 full bootstrap 真验 `{full:true, endpoint:"members"}`。

## 交付
- 每条 P0/P1 一个小 commit:`fix(P0-3): orders ON CONFLICT update all attribution cols`
- Co-Author: `Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>`
- push `main` 直接（不开 feature branch · P0 要紧）
- 汇报: P0 ☑ + P1 ☑/部分 · 跳过哪些理由
