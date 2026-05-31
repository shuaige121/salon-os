# Salon OS · 交接文档(2026-06-01)

> 给接手的人/agent:这份是**单一真相**的当前状态。先读这份,再看 `docs/contracts/` 里你被分到的合同。
> 全功能详解见 [`SYSTEM-FUNCTIONALITY.md`](./SYSTEM-FUNCTIONALITY.md);薪酬合规见 [`SG-PAYROLL-COMPLIANCE.md`](./SG-PAYROLL-COMPLIANCE.md)。

---

## 1. 这是什么 / 现在跑在哪

新加坡美业连锁 SaaS(租户 BB Studio Pte Ltd, 12 店)。**当前以自托管方式跑在 leonardpc**(`ssh leopc`, Ubuntu), 数据+计算全本机, 不依赖 Cloudflare D1。

| 服务 | 进程 | 端口 | 代码位置(leonardpc) |
|---|---|---|---|
| `salon-api` | `wrangler dev --local`(Miniflare 本地 D1) | 8787 | `~/salon-run/api` |
| `salon-web` | `next start` | 3100 | `~/salon-run/web` |
| `salon-pos-agent` | `node`(纯 Node 零依赖) | 19911 | `~/salon-run/pos-agent` |

三个都是 `systemd --user` 服务:`systemctl --user {status,restart} salon-{api,web,pos-agent}`。
真实数据已同步:**35,229 客户 / 317 员工 / 300,986 订单 / 13 法人 / 17 店**(历史数据, 最新约 2026-04)。

## 2. canonical 仓库 ↔ leonardpc 部署

- **canonical**(本机开发, 单一真相):`/mnt/d/claude-code-cli/wsl/projects/salon-os`。
- 后端 API **几乎全在单文件** `api/src/lean/routes.ts`(~3300 行, 9 个 `register*` 域函数 + 一堆 helper)。
- **改 API 后部署**:
  ```bash
  REPO=/mnt/d/claude-code-cli/wsl/projects/salon-os
  ssh leopc 'cat > ~/salon-run/api/src/lean/routes.ts' < "$REPO/api/src/lean/routes.ts"
  ssh leopc 'systemctl --user restart salon-api'
  ```
- **改 web 后部署**:推送改的文件 → `ssh leopc 'cd ~/salon-run/web && rm -rf .next && npx next build'` → `restart salon-web`。
- web 工作树注意:canonical 的 web 是 demo 混淆态;**合规页/cashier/打卡等以 leonardpc 运行版为准**, 改完两边都要落。

## 3. 必读的坑(踩过血泪)

1. **Miniflare 写可见性**:worker 运行时用 `sqlite3` 直接写 `.wrangler/state/.../*.sqlite` 的改动 **worker 看不到**。改数据/schema 必须:`systemctl --user stop salon-api` → `sqlite3 <db> "..."` → `start`。找库:`find ~/salon-run/api/.wrangler/state -path '*D1DatabaseObject*' -name '*.sqlite' ! -name 'metadata*' | head -1`。
2. **web chunk 404**:增量 `next build` 会致 "Refused to execute script" → 改 web 必 `rm -rf .next` 干净重建。
3. **PRAGMA foreign_keys=ON**:新 INSERT 的 FK 字段必须指向已存在行。坑过两次:① `payments.created_by` 撞 users FK(webhook 无登录态 → 用 intent.created_by);② `levy_calculations.rule_version_id` 撞 payroll_rule_versions FK(seed 了 `manual_current_levy`)。新建子表写入前先确认 FK 目标存在 + seed。
4. **重算删子表顺序**:cpf/sdl/levy_calculations 的 `payroll_item_id` FK **无 ON DELETE CASCADE** → 删 payroll_items 前必须先删这三张子表(见 recalculate 端点)。
5. **payroll_runs/items 有 `gross_cents >= 0` CHECK** → gross 不能为负(超额扣款 clamp 到 0)。
6. **money/payroll 逻辑“测试绿 ≠ 算对”**:必须造真实数据(staff_employment_terms 底薪 + staff_work_passes 外劳准证 + payroll_adjustments)跑一次 payroll run/recalc 才能暴露 FK/CHECK/计算错。
7. **Codex(codex:codex-rescue)易 hang**:用紧凑 prompt(rg 定位 + “出结论即停”),别让它全文件浏览。

## 4. 凭据 / 测试账号(集团全权用 owner)

- 集团:`owner` / `Salonosg-2026`(首登已改密)。
- POS 单店:`pos1` / `PosOne-Salon-2026`(落 /cashier, store_access=1684250984155914242)。
- 客户门户:phone `+6586519719` / `customer-test-2026`。
- 角色模型:`GLOBAL_STORE_ROLES = {owner}` 全局;其余角色(area_manager/store_manager/payroll_admin/accountant/cashier/staff)受 `storeIds`(来自 user_store_access)/`entityIds`(来自 entity-scope 角色)约束。
- seed 的法定规则版本:`manual_current_cpf`(OW $8000)、`manual_current_sdl`、`manual_current_levy`(rule_type=wp_levy, rules_json 含分档费率)。

## 5. 关键代码地标(routes.ts)

- 鉴权:`guard(c,[roles])` + `isGlobalStoreUser` + `scopeForStore`/`storeScopeSql` + `storeAllowed` + `payrollRunScope`(payroll 写端点归属校验)。
- 钱:`recalcOrder`、`createCardTxn`、`creditCardsForClosedOrder`、orders close/refund/void、`registerPayments`(checkout/webhook/intents + PaymentProvider 适配器 mock/hitpay/stripe)。
- 薪资:`buildPayrollItems`(底薪+提成+approved 调整 → `calcCpf`(Table1/2/3, OW顶 `CPF_OW_CEILING_CENTS=800000`)+ `computeEntityLevyTiers`(levy 边际分档)+ `calcSdl`)、`loadLevyConfig`、`/payroll/readiness`、`/payroll/runs/:id/statutory`。
- 数据层:`api/db/schema.sql`(52 表)、`api/db/seed.lean.sql`(法定规则/提成/卡类型 seed)。

## 6. 验证

- 类型:`cd api && npx tsc --noEmit`(干净;**忽略 routes.ts L73x/74x 预存的 customer-login strict 报错**, 那是历史遗留, 别新增别的)。`cd web && npx tsc --noEmit` 应干净。
- 真机冒烟:登录 owner → 造测试数据(停 api 写)→ 跑 payroll/收银 → curl/sqlite3 核对数字 → 清理测试数据 → 重启。Playwright + 系统 Chrome(`/usr/bin/google-chrome`, headless)做 UI 点测, 见 `~/salon-run/web/_*.mjs` 历史脚本。

## 7. 待办合同(在 `docs/contracts/`, 各自独立可丢给 agent)

| 合同 | 做什么 | 类型 |
|---|---|---|
| [C1](./contracts/C1-ir8a-ais-export.md) | IR8A 年度收入 + IRAS Auto-Inclusion(AIS)文件导出 | 后端 |
| [C2](./contracts/C2-foreign-worker-quota.md) | 外劳 quota / LQS 本地工计法 自动校验 + 超配预警 | 后端 |
| [C3](./contracts/C3-hr-compliance-web.md) | HR 合规 web 页:数据门禁 + 缴纳摘要(接 readiness/statutory 端点) | 前端 |
| [C4](./contracts/C4-payroll-edge-cases.md) | CPF 低薪过渡档($50–$750)+ 超额扣款 carry-forward 下月 | 后端薪资 |
| [C5](./contracts/C5-psp-go-live.md) | 支付接真 PSP(HitPay/Stripe)上线 — 依赖你先选 PSP | 集成 |

> 共享环境/坑/凭据见本文档 §2–§6;每份合同顶部也有精简版“必读环境”, fresh agent 直接照做即可。
