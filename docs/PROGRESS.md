# Progress · Salon OS

> 每完成一项 tick ☑ + 日期。每次 commit push 到 GitHub，Joe 随时看得见。
>
> Last updated: 2026-04-22

---

## 🎯 当前总览

| 阶段 | 状态 | 进度 |
|---|---|---|
| **Phase 0 · 基建** | 🟡 进行中 | 70% (D1 卡在 Joe) |
| **Phase 1 · Foundation** | ⏸ 等 Phase 0 | 0% |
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
- [ ] **CF D1 `salon-os` database** ← Joe 手动建 · 待 database_id
- [ ] api deploy 首次 (hello world 上线)
- [ ] DNS `api.salon-os.leonardchow.work` 解析 · 随 Worker 自动
- [ ] Verify `curl https://api.salon-os.leonardchow.work/health` 返回 200

---

## ⏸ Phase 1 · Foundation (C1 合同)

- [ ] `web/` Next.js 15 App Router 项目初始化
- [ ] Tailwind 4 + shadcn/ui 基础组件
- [ ] next-intl 框架 (zh-CN/en/ms/ta)
- [ ] PWA 配置 (manifest + workbox)
- [ ] Design tokens 定义 (color/typography/spacing)
- [ ] Auth mock + JWT session 前端流
- [ ] 153 页面骨架路由（placeholder "Coming soon"）
- [ ] 左侧菜单按 mrrj 位置排布
- [ ] 角色 switcher + 路由守卫
- [ ] 基础 layout (mobile-first · iPhone SE 375×667 优先)
- [ ] web deploy placeholder (空架子上线)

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
| 1 | D1 database_id | Joe (CF dashboard 建) | 今天 |
| 2 | Meta Business Suite 注册 | Joe | 并行不卡 |
| 3 | 业务决策 14 项（MASTER-PLAN §13）| Joe | 并行不卡 |
| 4 | 数据采集 17 店全量 | Joe 外包 | Phase 6 前 |

---

## 📝 Changelog

### 2026-04-22
- Project kick-off
- CF infra provisioned (KV × 2, R2 × 3)
- api Worker scaffold
- MASTER-PLAN v4 published
- GitHub repo `shuaige121/salon-os` created (private)
- First commit pushed
