# Contracts — 共用 README

> 所有 contract 进来之前先读这份。
> 每个 contract 文件(`CF*`, `C*`, `B*`, `U*`)都假设你已经读过这里。

## 什么是 contract

一个 contract = **单个 agent 两三小时内能独立完成的包**。
- 独立:不需要回来问 Joe
- 完整:有 input + output + 验收标准
- 幂等:做两次等同做一次(有失败随时重来)

## Agent 类型对照

| 类型 | 何时用 | 典型 contract |
|---|---|---|
| **Claude Opus(in-session · 主)** | 架构判断 / 关键 business logic / review / **所有部署运维** | CF0 · 关键 schema 设计 · 所有 deploy |
| **Codex CLI(非交互)** | 长任务 · 已明确的代码实现 · overnight 可跑 | CF1 / S1 / B1-B7 |
| **Sonnet Agent(subagent)** | 前端页面 · 翻译 · research | C2-C7 · C13 |
| **用户(Joe)** | 商业决策 · 法务 · 数据采集 | BLxx blockers |

### Agent 权限边界(铁律 · 2026-04-24)

**代码级 agent**(Codex + Sonnet subagent + 任何 subagent)
- ✅ 读 / 写 / 改文件 · 跑 `tsc --noEmit` / `pnpm typecheck` / 单元测试
- ✅ 写 SQL migration 文件(**不 apply**)
- ❌ `pnpm install` / `pnpm add`(装改依赖)
- ❌ `wrangler deploy` / `wrangler secret put` / `wrangler d1 execute --remote`
- ❌ 任何打 CF API 的 curl · `gh` 操作 · `git push` · 真实 network 调用

**主 Claude session**(唯一运维收口)
- ✅ `pnpm install` / `pnpm add` / 升级依赖
- ✅ `wrangler deploy` · `wrangler secret put` · `wrangler d1 execute --remote`
- ✅ `gh pr create` / `git push origin` / curl 生产
- 派 subagent 前必须在 prompt 里明说"不 install · 不 deploy · 不 apply"
- subagent 做完后由主 session 统一做部署 / seed / push

**为什么分**:部署 / 写生产 / 远端网络都有副作用 · 一个收口防撞 `wrangler.toml` / `pnpm-lock.yaml` / rate limit。误 deploy 难回滚。

## 所有 agent 进来第一步

1. `cat /mnt/c/Users/LEONARD/Desktop/salon-os/00-STATUS.md`
2. `cat /mnt/c/Users/LEONARD/Desktop/salon-os/01-OVERVIEW.md`
3. `cat /mnt/d/claude-code-cli/wsl/projects/salon-os/CLAUDE.md`
4. `cat /mnt/d/claude-code-cli/wsl/projects/salon-os/docs/MASTER-PLAN.md`
5. `cat /mnt/d/claude-code-cli/wsl/projects/salon-os/docs/BUSINESS-RULES.md`
6. `cat /mnt/d/claude-code-cli/wsl/projects/salon-os/docs/ENTITIES-STORES.md`
7. 读你被分配的 contract 文件

## Repo 地图(全路径记这)

| 位置 | 内容 |
|---|---|
| `/mnt/d/claude-code-cli/wsl/projects/salon-os/` | 代码 repo(git remote = shuaige121/salon-os) |
| `/mnt/d/claude-code-cli/wsl/projects/salon-os/api/` | Hono Worker 后端 |
| `/mnt/d/claude-code-cli/wsl/projects/salon-os/web/` | Next.js 15 前端 |
| `/mnt/d/claude-code-cli/wsl/projects/salon-os/docs/` | 规划 + business-rules + entities-stores + data-pipeline |
| `/mnt/d/claude-code-cli/wsl/projects/salon-os/migration/` | mrrj → sg D1 数据管线 + 历史 dump 处理 |
| `/mnt/c/Users/LEONARD/Desktop/salon-os/` | **这个目录** · 战略总控台(给 Joe 看) |
| `/mnt/c/Users/LEONARD/Desktop/salon-system/` | 旧 mrrj 调研 + 原 dump 路径(prefix `03-data/`) |

## Known data quirks (all agents must read)

- Employee master `employees_new-gen101.jsonl` 只覆盖 11 家活店里的 1 家。其余 16 家历史名字串出来的 277 行 ghost 员工是 `needs_review=1 + status='archived'`，只能当二等数据用，别当权威主数据。
- 2 家更早关店（Callista@Spa 2024 / callistabeauty 2023）的 entity 法人挂 Joe 名下占位（needs_review=1），14,854 单订单在 CF1 范围内入库。以后 Joe 在 SaaS UI 改 entity 名 / legal_owner 即可。
- GST 注册状态是**时序数据**。查询按 `order.business_date` 去 `org_entity_gst_history` lookup 当时状态。每行 history 带 `treatment='add_on' | 'absorbed'` 决定加价还是含税。订单层的 `gst_cents` 是手动算好的入库值，不可信为最终税务事实 — 以报表重算为准。
- 投诉 SLA / 投诉类别 / POS 阈值（bank_slip $1000 / auto_sign $50 / card_signature $500）全部运行时从 `sys_settings` 读取，禁止写死。
- 264,208 单 orders 的 `operator_id=NULL + legacy_operator_name="店长"` 是历史占位，不是真实员工，不能拿来做人效/归因真相。

## 生产 CF 资源

- Account ID:`f41aba71244aebf80643767410bb1dfc`(Joe's CF)
- D1 `sg` · uuid `b1347651-1aa9-433d-9603-031b7f4f351e` · APAC(SIN)
- API:`https://api.salonosg.com` · Worker `salon-os-api`
- KV:`SALON_OS_TOKENS` (6a901f30...a36a) + `SALON_OS_CACHE` (dc9ffbdc...32fe)
- R2:`salon-os-imports` · `salon-os-docs` · `salon-os-receipts`

## Commit 规范

- **每个 contract 一个(或几个紧耦)commit** · 不要混
- Title 格式:`<scope>: <what>`(例 `api: add /auth/login` · `db: seed payment methods`)
- Body 写 why + delta · 不写 how(代码自己说)
- 每个 commit 结尾加 agent 标识:
  ```
  Co-Authored-By: <Agent name> <noreply@anthropic.com>
  ```

## 数据库操作规则(铁律)

1. **永远 INSERT OR REPLACE + legacy_id** — 幂等是核心,重跑安全
2. **D1 写入走 Worker native binding**(`env.DB.batch(...)`)不走 wrangler 公网 SQL
3. **Money 永远 BIGINT cents** · 见 float 砍一次
4. **时区 SGT → UTC 存** · 应用层渲染 SGT
5. **FK 强校验** · 不完美数据打 `needs_review=1` 不丢
6. **关店 / 归档不删** · `status` + `closed_at` + 订单保留
7. **不碰 03-data/ 原 dump** · 只读
8. **GST 查询永远带日期** · 按订单 business_date 去 `org_entity_gst_history` 找当时的 is_registered + gst_rate + treatment,不可假设 entity 状态恒定

## 成本护栏(铁律 · 2026-04-24)

Joe 红线:**不要天价账单**。任何合同执行时必须遵守:

1. **不启用付费功能**:AI Gateway · Images · Stream · Email Workers · Browser Rendering · Vectorize — dashboard 上一个都别点
2. **Worker CPU per-invocation ≤ 10s**(wrangler.toml `cpu_ms = 10000`)· 防死循环
3. **不在热路径写 KV**($5/M writes 易爆)· 频繁状态放 D1
4. **R2 批量上传避免单文件 < 1KB**(Class A $4.50/M · 太碎会贵)· chunk ≥ 1000 条/文件
5. **避免 Worker 递归调用自己**(subrequest 限 1000 · 按请求数计费)
6. **Observability 不开全量 `console.log`**(按 log 行计费)· 只 log error + 关键 audit
7. 引入任何新付费资源前 · 必须估月账单上限 · 写进 contract 交付物 · 等 Joe 批

Budget Alert 设 $20/月(正常开销 $5-6 封顶)· 超了 Joe 收邮件 · CF 不自动停服 · 必须人工查。

## Review 规则

Agent 交付后,下一个 human-in-the-loop 的 Claude session 做:
1. `git diff` 看改动范围符合 contract scope
2. 跑 contract 指定的验收命令
3. 看 `needs_review=1` 数量是否合理
4. 按 scope 挑 3-5 行代码走一遍业务意图
5. 通过 → 合主干 · 否则打回带具体 diff line 指向

## Escalation

- 卡 business 决策 → 写进 02-TODO-ALL.md 🟣 Joe 待拍 · 不自己猜
- 卡第三方(ACRA / MOM / IRAS / Meta) → 写进 00-STATUS.md 卡点表
- 发现之前的 contract 有错 → 开新 contract(`Cxx-fixup`)· 不改历史

## Contract 列表索引

### 🔥 主线
- [S1 · Schema v1.2 Migration](S1-schema-v1-2.md) ← **所有下游合同的前置**
- [CF0 · Data Pipeline](CF0-data-pipeline.md)
- [CF1 · Bulk Load Finish](CF1-bulk-load-finish.md) — 含 14,854 单旧关店
- [C9 · Web Deploy](C9-web-deploy.md)
- [E1 · Employee Reconciliation](E1-employee-reconcile.md) ← C4 / C8 blocker
- [C8 · Auth Login + permissions.ts](C8-auth-login.md)
- [C2 · POS Cashier + 折扣审批 + 兑换流程](C2-pos-cashier.md)
- [C3 · Member + WhatsApp + Complaint](C3-member-whatsapp.md)
- [C4 · Staff + Attendance + HR](C4-staff-attendance.md)
- [C5 · Reports + GST 时序 lookup](C5-reports.md)
- [C6 · Settings + 品牌/社媒 + 阈值 + GST 维护 + 部门职位 + 价格策略](C6-settings-compliance.md)
- [C13 · 礼品/优惠券管理(会计端)](C13-gift-coupon-admin.md)

### 🟡 次要
- [C7 · i18n English](C7-i18n-en.md)
- [C10 · Products Ingest](C10-products-ingest.md)
- [C11 · Order Items Ingest](C11-order-items-ingest.md)
- [C12 · Cards Ingest](C12-cards-ingest.md)
- [C14 · emp_store_assignments Backfill](C14-store-assignments.md)

### 🟢 Phase 3 Backend(先别拆,等 Phase 2 出骨架)
在 02-TODO-ALL.md 列清单 · 逐条拉合同。
