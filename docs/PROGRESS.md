# Progress · Salon OS

> 每完成一项 tick ☑ + 日期。每次 commit push 到 GitHub，Joe 随时看得见。
>
> Last updated: 2026-04-22

---

## 🎯 当前总览

| 阶段 | 状态 | 进度 |
|---|---|---|
| **Phase 0 · 基建** | 🟡 进行中 | 95%(schema 建好,D1 灌 25%,余 400k 订单待 overnight)|
| **Phase 1 · Foundation** | ✅ 完成 | 100%(C1 by A1 · 2026-04-22)|
| **Phase 2 · 设计师并行** | ⏸ 等 Phase 1 | 0% |
| **Phase 3 · Backend 核心** | ⏸ 等 Phase 2 | 0% |
| **Phase 4 · Integration** | ⏸ | 0% |
| **Phase 5 · UAT Dual-Run** | ⏸ | 0% |
| **Phase 6 · Cutover** | ⏸ | 0% |

---

## ✅ Phase 0 · 基建（CF Infra + Repo）

- [x] CF KV `SALON_OS_TOKENS` 建好 · 2026-04-22
- [x] CF KV `SALON_OS_CACHE` 建好 · 2026-04-22
- [x] CF R2 `salon-os-imports` 建好 · 2026-04-22
- [x] CF R2 `salon-os-docs` 建好 · 2026-04-22
- [x] CF R2 `salon-os-receipts` 建好 · 2026-04-22
- [x] Monorepo skeleton (api/web/shared/docs/contracts) · 2026-04-22
- [x] api/ Hono Worker 骨架 (hello world + /health) · 2026-04-22
- [x] MASTER-PLAN.md 15 章撰写 · 2026-04-22
- [x] Git init + first commit · 2026-04-22
- [x] GitHub repo `shuaige121/salon-os` 私有 push · 2026-04-22
- [x] CF D1 `sg` 建好 · 2026-04-23 · uuid `b1347651-1aa9-433d-9603-031b7f4f351e`
- [x] api deploy 首次 · 2026-04-23 · Worker `salon-os-api` · 所有 binding probe 通过
- [x] Verify `https://salon-os-api.dinggege125.workers.dev/health` 返回 200 · DB probe true
- [x] 买域名 `salonosg.com` (CF Registrar) · 2026-04-23
- [x] 自定义域名 `api.salonosg.com` 上线 · 2026-04-23 · cert ~2min 签发
- [x] Schema v1 20 张表 apply 到 sg D1 · `api/db/schema.sql` · 2026-04-23
- [x] 归一 mrrj-migration 资产到 `migration/` + 吸收 `BUSINESS-RULES.md` · 2026-04-23
- [x] Seed 核心表:10 entities + 9 addresses + 16 stores + 29 payment_methods · 2026-04-23
- [x] Seed 员工 317 + 客户 35,172 · FK 0 violation · 2026-04-23
- [ ] txn_orders bulk load · 137,132 / 537,132(25%)· 余 400k overnight 补齐 · apply_orders.sh 幂等

---

## ✅ Phase 1 · Foundation (C1 合同) · 2026-04-22

- [x] `web/` Next.js 15 App Router 项目初始化 (15.5.15 + React 19 + TS strict)
- [x] Tailwind 4 + shadcn/ui 基础组件 (10 primitives · Claude Design tokens)
- [x] next-intl 框架 (zh-CN/en · ms/ta 砍掉)
- [x] PWA 配置 (manifest + icons 192/512 + apple-touch-icon + hand-rolled SW)
- [x] Design tokens 定义 — DESIGN-SYSTEM.md §1 `@theme` 原样入 globals.css
- [x] Auth mock (`lib/auth/mock.ts`) + middleware 路由守卫
- [x] 页面骨架：dashboard + cashier + 9 placeholder + /m + /m/clock + /c + /login + /demo
- [x] 左侧菜单 11 项 (nav-items.ts 对齐 mrrj + cashier 提一级)
- [x] 基础 layout shell (sidebar desktop / sheet mobile / topbar)
- [x] iPhone SE 375×667 响应式 (无横向滚)
- [x] 暗色模式 (`next-themes` + warm charcoal)
- [x] @opennextjs/cloudflare + wrangler deploy --dry-run 通过
- [ ] web 真实 deploy 上线 (push 后由 Joe 触发或下个合同完成)

---

## ⏸ Phase 2 · 设计师 Agent 并行（5 合同）

| 合同 | Agent | 模块 | 页数 | 状态 |
|---|---|---|---|---|
| C2 | Sonnet A | POS 收银 /cashier | 15 | ⏸ |
| C3 | Sonnet B | 会员 + WhatsApp + 投诉 | 12 | ⏸ |
| C4 | Sonnet C | 员工 + 打卡 + HR | 18 | ⏸ |
| C5 | Sonnet D | 报表 | 25 | ⏸ |
| C6 | Sonnet E | 设置 + 合规 | 20 | ⏸ |

每完成一个合同 tick ☑ + 写 PR URL。

---

## ⏸ Phase 2.5 · i18n 并行（3 合同）

- [ ] `locales/en.json` (Sonnet EN Agent)
- [ ] `locales/ms.json` (Sonnet MS Agent)
- [ ] `locales/ta.json` (Sonnet TA Agent)
- [ ] Legal / 合同模板 **人工复核**

---

## ⏸ Phase 3 · Backend (串行)

- [ ] D1 schema migration (30+ 表)
- [ ] Chart of accounts seed (SG Salon 特化)
- [ ] RLS / tenant middleware
- [ ] Auth + WebAuthn 注册流
- [ ] 交易双签服务
- [ ] Ledger posting 自动化
- [ ] Payroll 计算引擎 (2026 CPF/SDL/FWL)
- [ ] 报表 (全从 journal_postings 算)
- [ ] WhatsApp Cloud API 集成
- [ ] 投诉表单 + 自动 routing
- [ ] CPF CFF / IR8A / GST F5 导出

---

## ⏸ Phase 4 · Integration & QA

- [ ] Playwright E2E 每页 200
- [ ] 对账 script (新旧数据 diff · 给 UAT 用)
- [ ] Smoke test 所有 API endpoint
- [ ] Cache purge + deploy verify

---

## ⏸ Phase 5 · UAT Dual-Run

- [ ] 种子经理 HQ 培训（1 周前）
- [ ] 17 店 cutover day preparation
- [ ] 2-4 周 dual-run 开启
- [ ] Daily 对账 cron + 微信群通知
- [ ] Daily bug hotfix · P0 当日 · P1 2 日
- [ ] UAT 退出标准达成

---

## ⏸ Phase 6 · Cutover

- [ ] 老板签字
- [ ] 旧 mrrj 降级只读
- [ ] 新系统成 single source
- [ ] 1 周守望
- [ ] 撤 mrrj 访问 · 数据归档 R2

---

## 📎 Blockers

| # | 卡在什么 | 谁解 | 期待 |
|---|---|---|---|
| 1 | ~~api 域名~~ | ✅ salonosg.com 搞定 | - |
| 2 | Meta Business Suite 注册 | Joe | 并行不卡 |
| 3 | 业务决策 14 项（MASTER-PLAN §13）| Joe | 并行不卡 |
| 4 | 数据采集 17 店全量 | Joe 外包 | Phase 6 前 |

---

## 📝 Changelog

### 2026-04-23
- D1 `sg` provisioned (APAC · uuid b1347651-1aa9-433d-9603-031b7f4f351e)
- api Worker deployed · KV × 2 + R2 × 3 + D1 bindings all green
- `/health` probe on workers.dev URL returns 200
- Bought `salonosg.com` on CF Registrar · zone auto-active
- Bound Worker custom domain `api.salonosg.com` · cert signed in ~2min · /health 200 live

### 2026-04-22
- Project kick-off
- CF infra provisioned (KV × 2, R2 × 3)
- api Worker scaffold
- MASTER-PLAN v4 published
- GitHub repo `shuaige121/salon-os` created (private)
- First commit pushed
- **C1 foundation complete (Claude design theme)** — Next.js 15 + Tailwind 4 +
  shadcn/ui 10 primitives + next-intl (zh-CN/en) + PWA manifest/icons/SW +
  auth mock + route groups (web/mobile/public/auth) + 11 sidebar items +
  dashboard with 6 real stat cards + /demo QA page + opennext+wrangler
  dry-run green. Delivered by agent **A1**. See `contracts/FOUNDATION-DELIVERABLES.md`.
