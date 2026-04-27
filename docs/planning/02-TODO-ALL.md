# Salon OS — 所有待办(TODO-ALL)

> 整个项目的待办清单 · 分主次 · 每一条对应一个 contract ID。
> 完成一条在下一次 session 把 `[ ]` 改 `[x] + 日期`。

## 🔥 主线(解锁 MVP 的必须事)

| 状态 | ID | 名字 | 谁做 | 耗时 | 依赖 |
|---|---|---|---|---|---|
| ⏸ | **S1** | **Schema v1.2 迁移**(GST 时序化 / entity 品牌字段 / sys_settings / discount_approvals / 2 家关店补 entity) | Codex | 1h | 无 |
| ⏸ | S1 | Schema v1.2 迁移(Codex 进行中) | Codex | 1h | 无 |
| ⏸ | CF0 | Data Pipeline 改造(R2 + Worker native binding) · 代码已写本地验证过 · 暂未部署(等 S1) | Claude | 30-60 min | 无 |
| ⏸ | CF1 | 续灌 400k 订单 + 14,854 单旧关店 + order_items + cards + products | Codex(过夜) | 1-2h + 自动跑 | CF0 + S1 |
| ✅ | **C9** | **web 部署到 salonosg.com 完成** · 2026-04-24 · Version 9f6da17c · OpenNext+Wrangler | Claude | 20 min | 无 |
| ⏸ | E1 | Employee Reconciliation(orders 名字扫全店 + reconcile ghost + assignments) | Codex | 1-2h | CF1 |
| 🟢 | **C8** | **Phase 0 真 auth 部署** · PBKDF2 + HS256 JWT + 4 账号 seed · WebAuthn/多设备留 Phase 3 | Claude | 45 min | 无 |
| ✅ | **C2** | POS 折扣审批 + 优惠/礼品兑换 3 新页 | Sonnet A | 3-5h | C9 + S1 |
| ✅ | **C3** | 会员 + WhatsApp + 投诉 12 页 | Sonnet B | 2-4h | C9 |
| ⏸ | C4 | 员工 + 打卡 + HR 18 页 `[blocked by E1]` | Sonnet C | 2-4h | C9 + E1 |
| ✅ | **C5** | 报表 25 页 + GST 时序 lookup helper | Sonnet D | 3-5h | C9 + S1 |
| ✅ | **C6** | 设置 18 路由 + permissions.ts 22 条 + GST v2 时间线 | Sonnet E | 3-5h | C9 + S1 |
| ✅ | **C13** | 礼品/优惠券管理 4 页 + RBAC + audit | Sonnet F | 2-3h | C9 + S1 + C8 |

**并行策略**:S1 + CF0 + C9 先做；S1 完 fire C2/C3/C5/C6/C13；E1 做完再 fire C4 + C8。4-5 天出可点骨架。

## 🔴 Auth 权限缺口(2026-04-24 上线后发现 · 高优先级补完)

现状:C8 只做了 Phase 0(登录 endpoint + 4 seed 账号 + JWT 签发) · 中间件只检查 cookie 存在 · **role-based enforcement 基本没做**。

| 状态 | ID | 名字 | 谁做 | 耗时 |
|---|---|---|---|---|
| ⏸ | **C8-A** | Middleware 升 JWT decode + 按 `role × path` 查 permissions.ts 做路径级 gate | Codex | 2h |
| ⏸ | **C8-B** | 前端各页面挂 role guard(dashboard / cashier / members / reports 补 `requirePermission()` · 已挂的只有 C6 settings + C13 admin) | Sonnet × 3 并行 | 2-3h |
| ⏸ | **C8-C** | 后端 API endpoint 验 JWT + role check middleware(所有非 /auth/* /health 路由) | Codex | 1-2h |
| ⏸ | **C8-D** | Logout UI 按钮(header 下拉) + 修改密码页 /settings/me/password | Sonnet | 1h |
| ⏸ | **C8-E** | 失败锁定用户友好提示(5 次锁 5 分钟 · 显示"账号锁定 请 X 分钟后重试") | Sonnet | 30min |
| ⏸ | **C8-F** | Token refresh(30d refresh cookie) + 过期自动 silent re-auth | Codex | 1-2h |
| ⏸ | **C8-G** | 前端 `fetch()` 帮手自动带 `Authorization: Bearer token`(否则各页面 API 调用都要自己挂) | Sonnet | 30min |

**注意**:所有页面目前默认对 has-cookie 用户开放(middleware 只看 marker cookie) · 员工登录后看到的权限上下限**在应用层没做** · 真的 role gate 要等 C8-A/B 完成才生效。

## 🟠 前端数据接入缺口(2026-04-24 发现)

C2/C3/C5/C6/C13 5 个前端 agent 全部用 **fixture 数据**(按合同 Phase 2 设计) · D1 里的 35k 会员 / 137k 订单 / 317 员工**没连到前端**。

| 状态 | ID | 名字 | 谁做 | 耗时 |
|---|---|---|---|---|
| ⏸ | **D1** | `/api/stats` 聚合 endpoint(会员数 · 订单数 · 今日营收 · 今日单量) · Dashboard 接入 | Claude | 30min |
| ⏸ | **D2** | `/api/members` list + 搜索(手机号 / 姓名) · 分页 · 会员列表接入 | Claude | 1h |
| ⏸ | **D3** | `/api/orders` list · store/date 过滤 · 分页 · 订单列表接入 | Claude | 1h |
| ⏸ | **D4** | `/api/reports/revenue` 真聚合(SUM net_cents GROUP BY store/day) · 报表接入 | Claude | 1h |
| ⏸ | **D5** | `/api/employees` list · 员工接入 | Claude | 30min |

报表里 GST 拆分 / 佣金 / 成本等复杂项 **保留 fixture** · 等 Phase 3 ledger + payroll 合同完再接。

## 🟡 次要(MVP 后再做也行,但现在派了不亏)

| 状态 | ID | 名字 | 谁做 | 耗时 |
|---|---|---|---|---|
| ⏸ | C7 | i18n `locales/en.json`(zh-CN → en) | Sonnet EN | 1-2h |
| ⏸ | C10 | prd_products / prd_categories 灌库(from inventory_categories.jsonl + orders.extension.items) | Codex | 1-2h |
| ⏸ | C11 | txn_order_items 从 orders.paymentItem 展开 | Codex | 1-2h |
| ⏸ | C12 | cst_cards + cst_card_transactions 从 open_card.jsonl + topup/consume 推 | Codex | 2h |
| ⏸ | C14 | emp_store_assignments 从 orders 历史串调动 | Codex | 1h |

## 🟢 第三阶段(Phase 3 后端核心 · 串行做)

| ID | 名字 | 谁做 |
|---|---|---|
| B1 | 双签交易(staff+manager · manager+finance daily close) | Codex |
| B2 | Ledger posting(chart_of_accounts · journal_entries · journal_postings · balance_cache) | Codex |
| B3 | Payroll 2026(CPF/SDL/FWL 按 BUSINESS-RULES.md) | Codex |
| B4 | WhatsApp Cloud API + 客户号代理(店员不见真实手机) | Codex |
| B5 | 投诉 auto-routing(SLA + severity + assigned_to) | Codex |
| B6 | CPF CFF / IR8A AIS / GST F5 导出 | Codex |
| B7 | RLS / tenant middleware(group-level 单租户,预留 multi) | Codex |

## 🔵 UAT + Cutover(Phase 4-6)

| 状态 | ID | 名字 |
|---|---|---|
| ⏸ | U1 | Playwright E2E per page(冒烟 + 关键路径) |
| ⏸ | U2 | 对账 script(salon-os vs mrrj 每日 diff · 差异 > 1% 告警) |
| ⏸ | U3 | 种子经理 HQ 培训(cutover 前 1 周) |
| ⏸ | U4 | 17 店 cutover day · 周日凌晨 freeze mrrj + 最终 seed |
| ⏸ | U5 | 2-4 周 dual-run · daily hotfix P0 当日 / P1 48h |
| ⏸ | U6 | 老板签字 + mrrj 降级只读 + 数据归档 R2 |

## 🟣 Joe 待拍(剩余)

- [ ] 商户主号 WhatsApp 用已有号还是新办 +65 号(不紧急 · WhatsApp Cloud API 集成时再定)
- [ ] Supabase / 新 CF token 现阶段不需要 · 跑起来再说
- [ ] Bug tracker 选啥(微信群 / Notion / Linear)

### 已拍板(2026-04-24 session · 落进 S1 + contracts)

- [x] 17 店卖产品(库存模块做, SKU + 卖单记账 · 进销存 Phase 后期再说)
- [x] MENU-PLAN 做 6 页: 礼品兑换 + 礼品管理 + 赠送优惠券 + 优惠券管理 + 价格策略 + 部门职位设置 · 砍 4 项: 挂单/还款/房间手牌/附属信息模板
- [x] 大单 bank slip 拍照阈值 $1000 · 进 sys_settings
- [x] 小单 auto-sign 阈值 $50 · 进 sys_settings
- [x] 客户签名卖卡 ≥$500 · 进 sys_settings
- [x] FB Page SaaS 模式 · entity 挂 fb_page_id/wa_business_account_id
- [x] 投诉 SLA 默认 24h · 进 sys_settings
- [x] 投诉类别 7 个先跑 · 不够加 · 进 sys_settings
- [x] GST 注册状态时序化 · 新增 org_entity_gst_history 表 + treatment(add_on/absorbed)
- [x] 2 家更早关店法人挂 Joe 名下占位 · 14,854 单灌库 · BL2 取消

## ⚫ 已完成(追溯 · 不重复)

- [x] 2026-04-22 · Project kick-off
- [x] 2026-04-22 · CF infra(KV × 2 + R2 × 3 + api Worker scaffold)
- [x] 2026-04-22 · C1 Foundation by Agent A1(Next.js 15 + Tailwind + shadcn + auth mock + 153 页骨架)
- [x] 2026-04-22 · GitHub repo `shuaige121/salon-os` 创建
- [x] 2026-04-23 · D1 `sg` 建 + Worker deploy + 绑 api.salonosg.com
- [x] 2026-04-23 · salonosg.com 域名买 + cert 签
- [x] 2026-04-23 · Schema v1(20 表 · 490 行 · 53 索引)apply
- [x] 2026-04-23 · 归一 mrrj-migration repo 到 salon-os/migration
- [x] 2026-04-23 · 吸收 BUSINESS-RULES.md(Joe 4 轮决定)
- [x] 2026-04-23 · 11 entities + 16 stores + 29 payment methods seed
- [x] 2026-04-23 · 317 employees + 35,172 customers 灌库
- [x] 2026-04-23 · 137,132 orders 灌库(25% · 其他过夜)
- [x] 2026-04-23 · `docs/ENTITIES-STORES.md` · `docs/DATA-PIPELINE.md` · `migration/MIGRATION-REPORT.md`
- [x] 2026-04-23 · `CLAUDE.md` + `TODO.md` in repo(session 切换用)
- [x] 2026-04-23 · 桌面 `salon-os/` 战略总控台(这份)
- [x] 2026-04-24 · MASTER-PLAN §13 Joe 全部拍板 · BL2/BL4 解除 · 新增 S1 schema v1.2 合同
- [x] 2026-04-24 · 成本护栏定 · Budget Alert $20 · CPU 10s · Rate Limit · 禁开付费功能
- [x] 2026-04-24 · **C9 Web Deploy** · salonosg.com 上线 · OpenNext Cloudflare adapter · Version 9f6da17c
- [x] 2026-04-24 · **C2 · C3 · C5 · C6 · C13 前端** 5 个 Sonnet agent 并行交付 · ~60+ 页全部 typecheck 0 error
- [x] 2026-04-24 · **C8 Phase 0 真 auth** · api /auth/login · /auth/me · /auth/logout · PBKDF2-SHA256 · HS256 JWT · 4 seed 账号进 sys_users
- [x] 2026-04-24 · Agent 分工铁律写进 CLAUDE.md + contracts/README.md(Codex 不 deploy · 主 Claude 收口运维)

---
**同步源**:此文件由 Claude 维护 · 每次完成/新增一条 contract 就更新。
