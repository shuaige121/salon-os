# Salon OS · 交接文档(2026-06-02 更新)

> 给接手的人/agent:这份是**单一真相**的当前状态。先读这份,再看 `docs/contracts/` 里你被分到的合同。
> 全功能详解见 [`SYSTEM-FUNCTIONALITY.md`](./SYSTEM-FUNCTIONALITY.md);薪酬合规见 [`SG-PAYROLL-COMPLIANCE.md`](./SG-PAYROLL-COMPLIANCE.md);全系统审计见 [`AUDIT-2026-06-01.md`](./AUDIT-2026-06-01.md)。

---

## 0. 进展更新(2026-06-02)· 必读

自 6-01 交接以来做了**全系统审计 + 阻碍项修复 + Codex 检查 + 每店 POS 建号**。

### 已做(均真机验证通过)
- **审计**(`AUDIT-2026-06-01.md`, 46-agent): 6 P0 + 32 P1。
- **阻碍项修复**(3 agent 并行): recalc 对导入单加守卫(防清零历史营收, 判据 `legacy_id IS NOT NULL`)、3+1 处跨 entity 越权(reports/payroll、payroll/runs list+**create**、audit)、CPF AW 年顶、退款过充储值卡、cpf 记 $7400→$8000、退款行原子超退、card adjust 上限、users deactivate/reactivate、新建 `discount_approvals` 表+端点、export 路由顺序、会员详情页去 MOCK、设置页/卡弹窗优雅降级。
- **Codex 检查**(紧凑分域, 用法见桌面 `Codex-老毛病.md`): 揪出我修复里 4 个新 P0(payroll create 漏 scope、reports/payroll 缺 store 维、AW YTD 没限历史期、折扣审批跨店+FK 崩)→ 全修 → Codex 复检 **0 残留**。
- **每店 POS**: 15/17 非归档店建 cashier 账号(脚本 `onboarding/provision-pos-accounts.mjs`), 真 Chrome 15/15 登录落 /cashier。统一密码 `PosStore-2026`(**上线前每店应改**)。

### ✅ Money 5 P0(Codex 发现 → 2026-06-02 已修 + 真机验证)
同一系统性弱点"条件 UPDATE 后不查 `changes()`"已统一加固:① inline 卡扣改成先条件 UPDATE+`changes()===1` 校验再记 payment(防 TOCTOU); ② void 拒已 voided/refunded(`ORDER_ALREADY_FINALIZED`); ③ mock provider 生产环境(APP_ENV=production)无密钥则 webhook 一律 invalid(防伪造 paid); ④ webhook 幂等改成先原子翻 intent pending→paid 并查 changes, 只有翻成功才写 payment(重投验证 posted payment 仍=1)。createCardTxn 本就有 `changes()!==1 throw` 守卫(残留:UPDATE 与流水 insert 非同批的极小窗, 已注记)。

### 🟠 未修复 · 待办(优先级 ↓)
- **Build 2 项(Codex)**: ① order create `gross=qty*unit` 未预校验负输入 → 撞 `order_items.gross_cents>=0` CHECK(500), 应入参 clamp/校验; ② 3 个 vitest 失败(lean-smoke/security)**非回归**——测试以 `owner/000000`(从未改密)登录后直接操作, 撞首登强制改密守卫返 403; **修测试**(先 change-password 或 seed `password_changed_at`), 守卫本身对。
- **有意 defer**: 退款回卡 per-card 上限非原子(D1 无行锁)、bonus 未全接(POS 卡支付/开卡 promo)、Codex 薪资/安全两路本轮 **hung 未出结论**(紧凑重跑)。
- **功能新建**(见 §7 contracts)+ **历史明细回填**: `order_items/payments/gst/member_cards` 源**不可达**——明细在 `seed_data.py` 规范化时被丢, 原始 dump 没了; 需 Joe 用 MRRJ 凭据重导 或 给 CF 凭据拉 R2 `salon-import-backups`/D1 `mrrj-salon`(详见 AUDIT)。**recalc 守卫已止损, 回填非 go-live 阻碍**。

### 预约系统
后端完整可用(CRUD+availability+状态机, 真机验过), 但**无前端页 + 不在 nav + 0 数据**。建预约 UI 是高频前台刚需(留作 contract)。

### ⚠️ canonical 未 commit
本轮(审计修复 + Codex 修复)改动**部署到 leonardpc 运行了, 但 canonical 未 commit**。上次 commit 是 `7479e7f`(6-01 那轮)。接手者按需 commit。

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
7. **Codex(codex:codex-rescue)易 hang**:宽泛任务必卡(实测卡 30 分钟无结论;并行 4 路有 2 路 hung)。用紧凑 prompt(rg 定位 + 固定收尾 “出结论即停”)、范围切小、最多并行 2 路。详见桌面 `Codex-老毛病.md`。
8. **条件 UPDATE 不查 `changes()` = 静默不一致**:代码大量用 `UPDATE ... WHERE balance>=?` 做并发防护, 但写完不查 `changes()` → 条件不满足时改 0 行, 而代码继续写了 payment/流水 = “钱记了没扣”。改 money 写入务必 `changes()===1` 校验 + 关键去重加 UNIQUE(见 §0 Money 5 P0)。
9. **首登强制改密守卫会让"裸登录直接操作"返 403**:`owner/000000`(或任何 `password_changed_at` 为空的账号)登录后, 除 change-password/logout/me 外所有端点返 403 PASSWORD_CHANGE_REQUIRED。写测试/脚本要么先走改密、要么 seed `password_changed_at`。这是对的行为, 不是 bug(3 个过期 vitest 就栽在这)。

## 4. 凭据 / 测试账号(集团全权用 owner)

- 集团:`owner` / `Salonosg-2026`(首登已改密)。
- POS 单店:`pos1` / `PosOne-Salon-2026`(落 /cashier, store_access=1684250984155914242)。
- 客户门户:phone `+6586519719` / `customer-test-2026`。
- 角色模型:`GLOBAL_STORE_ROLES = {owner}` 全局;其余角色(area_manager/store_manager/payroll_admin/accountant/cashier/staff)受 `storeIds`(来自 user_store_access)/`entityIds`(来自 entity-scope 角色)约束。
- seed 的法定规则版本:`manual_current_cpf`(OW $8000)、`manual_current_sdl`、`manual_current_levy`(rule_type=wp_levy, rules_json 含分档费率)。
- **每店 POS 账号**(2026-06-02 建):15 个 `pos.<店slug>`(如 `pos.newgen101`/`pos.danhana`/`pos.cleospa`)+ 原 `pos1`,统一密码 `PosStore-2026`,各绑自己 store。重建/补店用 `onboarding/provision-pos-accounts.mjs`(停 api → node 脚本 → 起)。
- **⚠️ owner 密码会被探测类 agent 改掉**:本会话审计 agent 探 reset-password/change-password 端点时把 owner 的 `password_hash` 改了 + `password_changed_at` 置空(→ 登录后所有端点 403 PASSWORD_CHANGE_REQUIRED)。**修复**:停 api → 用 `api/src/auth/pbkdf2.ts` 同款 PBKDF2 算 `Salonosg-2026` 的 hash → `UPDATE users SET password_hash=?, failed_login_count=0, locked_until=NULL, password_changed_at='<非空>' WHERE login_name='owner'` → 起 api。**给探测 agent 用独立测试账号, 别让它们碰 owner。**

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
| ~~C6~~ ✅ 已修 | Money 并发硬化(Codex 5 P0)—— 2026-06-02 完成, 见 §0。 | 后端 |
| **C7** | 预约前端(日历/约客页,接已就绪后端 + 加 nav-items.ts)+ Build 2 项(order 入参校验、修 3 个过期测试) | 前端+后端 |
| [C1](./contracts/C1-ir8a-ais-export.md) | IR8A 年度收入 + IRAS Auto-Inclusion(AIS)文件导出 | 后端 |
| [C2](./contracts/C2-foreign-worker-quota.md) | 外劳 quota / LQS 本地工计法 自动校验 + 超配预警 | 后端 |
| [C3](./contracts/C3-hr-compliance-web.md) | HR 合规 web 页:数据门禁 + 缴纳摘要(接 readiness/statutory 端点) | 前端 |
| [C4](./contracts/C4-payroll-edge-cases.md) | CPF 低薪过渡档($50–$750)+ 超额扣款 carry-forward 下月 | 后端薪资 |
| [C5](./contracts/C5-psp-go-live.md) | 支付接真 PSP(HitPay/Stripe)上线 — 依赖你先选 PSP | 集成 |

> 共享环境/坑/凭据见本文档 §2–§6;每份合同顶部也有精简版“必读环境”, fresh agent 直接照做即可。
