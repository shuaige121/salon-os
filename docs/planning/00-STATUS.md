# Salon OS — 当前状况(STATUS)

> Joe 打开桌面第一个看的文件。3 分钟看完 = 知道现在在哪。
> 最后更新:2026-04-24 · 下次会话开始时 Claude 必须再更新一次。

## 一句话

基建 100% · 前端 5 模块上线(salonosg.com)· 真 auth 活(PBKDF2+JWT · 4 seed 账号)· 历史数据仍 25%(FK 健康)· 下一步:S1 Codex schema 落 → CF0 部署 → CF1 灌剩 400k · C4/E1 走 Employee Reconciliation 路径。

## 上线链路

| 服务 | URL / 值 | 状态 |
|---|---|---|
| GitHub repo | https://github.com/shuaige121/salon-os | ✅ private |
| API | https://api.salonosg.com/health | ✅ 200 · 全 binding 绿 · JWT secret 配好 |
| API /auth/login | https://api.salonosg.com/auth/login | ✅ 真 PBKDF2+JWT · 4 seed 账号 |
| **Web** | **https://salonosg.com** | ✅ **2026-04-24 上线** · Version 9f6da17c · 登录页真调 API |
| D1 `sg` | uuid `b1347651-1aa9-433d-9603-031b7f4f351e` · APAC | ✅ 20 表 · 122 MB · sys_users 4 行 |
| Workers 域名 | salon-os-api.dinggege125.workers.dev · salon-os-web.dinggege125.workers.dev | ✅ backup URLs |
| KV × 2 + R2 × 3 | 配好 | ✅ |

## 数据已入库(sg D1)

| 表 | 行数 | 源数据 | FK |
|---|---|---|---|
| sys_roles | 5 | 内置(boss/finance/manager/staff/customer) | — |
| org_entities | 10 | 9 Pte Ltd + 1 Business · Joe 确认 | ✅ |
| org_addresses | 9 | 11 物理点 · Jurong 495/502 合并 | ✅ |
| org_stores | 16 | 11 活 + 5 关 · 含 3 家更早关店 | ✅ 2 closed 无 entity(待补) |
| fin_payment_methods | 29 | 从 orders 扫 distinct | ✅ |
| emp_employees | 317 | 40 master + 277 ghost(从 orders 名字) | ✅ |
| cst_customers | 35,172 | members_ALL_enterprise.jsonl | ✅ |
| **txn_orders** | **137,132 / 537,132(25%)** | consume+topup+open_card+package_sale | ✅ 0 violation |

**未入库**:order_items(明细行)· cst_cards(卡)· prd_products(服务/商品)· txn_payments · emp_attendance · sys_users — schema 建好,数据在 Phase 3 或 CF0/CF1 完成后补。

## 卡点(阻塞下一步)

| # | 卡什么 | 谁解 |
|---|---|---|
| **BL1** | 剩 400k 订单灌库 | 走 CF0 · R2+Worker native binding,否则 wrangler 公网 SQL 慢 + D1 CPU 限制 |
| **BL3** | Meta Business Suite 注册 | Joe · 并行不卡 |

**已解除**(2026-04-24 session):
- ~~BL2~~ · 2 家关店挂 Joe 名下占位 · 14,854 单进 CF1 灌库范围
- ~~BL4~~ · MASTER-PLAN §13 Joe 全部拍板 · 见 `contracts/S1-schema-v1-2.md` 和 C2/C6/C8 scope 扩展

## 最近操作 log(git 最后 10 条)

```
8f09929 docs: CLAUDE.md + TODO.md for session continuity
94f0280 data transform + pipeline · 317 emp + 35k cst loaded · 537k orders loading
589e425 schema v1 + seed core · 20 tables live in sg D1
2a81f85 归一 · absorb mrrj-migration toolchain + BUSINESS-RULES
d725573 / 6fbd180 / c97bcbc / d390ea3 · entity-store 映射迭代
dbd53ae api: swap custom domain to api.salonosg.com · cert live
301f28d api: bind D1 sg + deploy
```

## 下一步(优先级序)

已完成(2026-04-24)标 ✅,等 Codex 标 🟡,待处理标 ⏸:

1. ✅ **C9 web 部署** · salonosg.com 上线 · OpenNext 适配器
2. ✅ **C8 Phase 0 真 auth** · PBKDF2-SHA256 + HS256 JWT + 4 seed 账号
3. ✅ **C2/C3/C5/C6/C13 前端** · 60+ 页 typecheck 0 error
4. 🟡 **S1 · Schema v1.2**(Codex 后台跑中) — GST 时序 / 品牌字段 / sys_settings / discount_approvals / 2 家关店补 entity
5. ⏸ **CF0 · Data Pipeline**(代码写完本地测过 · 待 S1 完统一部署)
6. ⏸ **CF1 · 续灌 400k + 14,854 单旧关店**(Codex 过夜 · 依赖 CF0 + S1)
7. ⏸ **E1 · Employee Reconciliation** → 解锁 **C4 员工/HR** + C8 Phase 3 WebAuthn 完整版

## 成本护栏 (2026-04-24 新增)

- CF Budget Alert 设 $20/月(正常开销 $5-6)
- Worker CPU per-invocation 限 10 秒
- `/api/*` 接 Rate Limiting Rules(免费 10k/月)
- 不在 CF dashboard 启用付费功能(AI Gateway · Images · Stream · Email Workers)
- 细则见 MASTER-PLAN §16 或 contracts/README.md 底部

## Claude 本次对话消耗

已耗大约 60% context · 接下来 agent 分发是对的 · 单点硬干不是。

---
**下次会话开始**:读 `01-OVERVIEW.md` → `02-TODO-ALL.md` → `contracts/README.md` → 挑一个 contract 执行。
