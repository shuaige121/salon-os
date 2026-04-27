# Salon OS — Claude Context

> 任何 Claude session 进到这个目录要读的第一份文件。保持短。
> 真正的进度看 `docs/PROGRESS.md`。
> 当前新的产品规格看 `docs/lean-os/README.md`；旧 `docs/MASTER-PLAN.md` 只作历史参考。

## 这是什么

Joe Chow 的 SG 美业连锁 **内部多店运营系统** · 替代中国茂日软件 Pro。
**10 家 Pte Ltd 法人 · 11 个物理门店(10 活 + 1 关) · 35k 会员 · 558k 历史订单**

## 当前目标

先按 `docs/lean-os/` 把数据库字段、公式、页面、权限、审计逻辑定清楚，再收敛现有代码。不要继续按外部 SaaS 平台化方向扩张。

## 技术栈 · 决定了就别改

- **Runtime**:Cloudflare Workers + Hono(TS)
- **DB**:Cloudflare D1(SQLite · 单库 · 20 表 · schema 见 `api/db/schema.sql`)
- **KV × 2**(TOKENS + CACHE)· **R2 × 3**(imports/docs/receipts)
- **Frontend**:Next.js 15 + Tailwind 4 + shadcn/ui · PWA · next-intl(zh-CN/en)
- **Domain**:`api.salonosg.com`(live)+ `salonosg.com`(待部署)

## Critical paths — 认准这几个

| 事 | 位置 |
|---|---|
| 当前单一真相源 | `docs/lean-os/README.md` |
| 旧大计划(历史参考) | `docs/MASTER-PLAN.md` |
| 进度 | `docs/PROGRESS.md` |
| 业务规则(Joe 已决) | `docs/BUSINESS-RULES.md` |
| 法人/店/地址映射 | `docs/ENTITIES-STORES.md` |
| 数据管道设计 | `docs/DATA-PIPELINE.md` |
| 迁移报告 | `migration/MIGRATION-REPORT.md` |
| 活 TODO | `TODO.md` |
| Schema | `api/db/schema.sql` |
| Transform 脚本 | `migration/transform/*.py` |

## Sg D1(活库 · 生产)

- Name: `sg` · UUID: `b1347651-1aa9-433d-9603-031b7f4f351e` · Region: APAC(SIN)
- Binding: `DB` in `api/wrangler.toml`
- 永远通过 `wrangler d1 execute sg --remote --file=...` 写入 · **不碰本地 SQLite**
- INSERT OR REPLACE 幂等是铁律(legacy_id 唯一)

## 做事规则(给任何 Claude)

1. **不碰 03-data/ 原 dump** — 只读,转换后再用
2. **D1 不能并发写** — 同时多个 `d1 execute --file` 会 "Currently processing a long-running import",串行
3. **Money 永远 BIGINT cents** — float 见一次砍一次
4. **FK 强校验** — `PRAGMA foreign_keys=ON`,`needs_review=1` 标记不完美行而非丢掉
5. **历史店不删** — 关店也留 `status='closed' + closed_at`,订单照迁
6. **legacy_id 贯穿所有 import 表** — 是幂等键 · 是追溯链

## 这个项目里 Codex 什么时候接?

- 558k 订单灌库 → **否**,wrangler 串行跑,Claude 监 Monitor 就行
- 数据转换 transform.py → **已做**,Claude 写 Python OK
- 前端 C2-C6 的 5 个设计合同 → **是**,每合同 1 个 Sonnet agent 并行
- C8 登录(WebAuthn + JWT + Argon2id)→ **可以**,建议给 Codex,约 3-4h

## Agent 分工(铁律 · 2026-04-24)

不同 agent 能做的事严格划分,防止越界误操作:

### Codex / Sonnet subagent / 任何"代码级"agent
**可以**:
- 读文件 / 写文件 / 改文件(`Read` / `Write` / `Edit`)
- 跑 `tsc --noEmit` / `pnpm typecheck`(检查类型不装依赖)
- 跑 `pnpm test` / 单元测试(如果已有 deps)
- 写 SQL migration 文件(但不 apply)

**不可以**:
- ❌ `pnpm install` / `pnpm add` / `npm i`(装/改依赖)
- ❌ `wrangler deploy` / `wrangler secret put`(部署 · 改生产)
- ❌ `wrangler d1 execute --remote`(改生产数据)
- ❌ 任何打 CF API 的 curl
- ❌ `git push` / `gh pr create`(改远端)
- ❌ 任何真实 network 调用到外部服务(Meta / WhatsApp / Stripe 等)

### Claude 主 session(本人)
**负责运维/部署/外部 I/O**:
- `pnpm install` / `pnpm add`(装 / 升级依赖)
- `wrangler deploy`(部署 Worker / Pages)
- `wrangler secret put`(配生产 secret)
- `wrangler d1 execute --remote`(写生产 D1)
- `gh` 操作(创 PR / issue / review)
- `git push origin`(推 GitHub)
- 真实 HTTP 调用(`curl https://...`)

**派 Codex / Sonnet 前**:
- 在 prompt 里明确说"不要 `pnpm install` / 不要 deploy / 不要 apply remote"
- 任务结束后由主 session 统一做部署 / seed / push 三件事

**为什么这么分**:
- 部署 / 写生产 / 远端网络 都有副作用 · 需要一个收口
- subagent 并行可能撞 `wrangler.toml` / `pnpm-lock.yaml` / rate limit
- 代价差异:改文件随便再写 · 误 deploy / 误写 D1 难回滚

## Joe 这个人 · 你要记住的

- 直接、不绕,说"ok" 就是 go
- 不拍板的时候是因为信息不齐,补齐再问
- 讨厌流水账 · 汇报要结论先行
- "完全不用的页面就删掉" · "配套用原来的就行" = 不要过度设计,1:1 对标 mrrj 习惯
- 母语中文,代码/命令/commit message 用英文

## 交接模板(session 切换必读)

新 session 接手,5 步完成 orientation:
1. 读这份 CLAUDE.md
2. 读 `TODO.md` — 看当前 in_progress 任务
3. 读 `docs/PROGRESS.md` — 看大阶段在哪
4. 看 `git log --oneline -10` — 最近动作
5. 问用户"现在要推哪一条?"而不是猜

**不要做的事**(session 切换最容易跑偏的):
- 不要凭记忆推测当前状态 → 用 git log + D1 查询核对
- 不要基于旧 session 的"似乎要做 X" 开干 → TODO.md 写了才算数
- 不要重建已经做过的事 → schema.sql 就 1 份,不建第 2 份

## 历史决定(别再翻旧账)

- ✅ 用 D1 不用 Postgres — Joe 认了,性能/成本都够
- ✅ 单库 · 表前缀分域 · 不分多库 — 跨库 JOIN + 事务不可行
- ✅ salonosg.com(CF Registrar 买的)· 不用 3 级子域
- ✅ 11 实体映射已完成 · 2 家更早关店(2023-2024)法人未知,`entity_id=NULL+needs_review=1`,订单不迁
- ✅ Dan Hana beauty = Yishun 417 Dan Hana Pte Ltd 的美容子档(同址单法人)
- ✅ callista studio beauty = Tampines 826 Callista Studio @ Spa 的美容子档
- ✅ Hougang 106(Style Fashion Salon)已关店 · 订单照迁 status=closed
