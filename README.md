# Salon OS

> SG 美业连锁 17 店 / 6 品牌自建 SaaS · 替代中国茂日软件 Pro (mrrjvip)

**Owner**: Joe Chow · **Start**: 2026-04-22 · **Target MVP**: 8-10 周

---

## Quick Links

| 看什么 | 去哪 |
|---|---|
| 🤝 **交接文档** · 当前状态/运行栈/坑/凭据/验证 · **接手先读这份** | [`docs/HANDOFF.md`](./docs/HANDOFF.md) |
| 🔍 **全系统审计** · 6 P0 + 32 P1(阻碍项已修, 状态见 HANDOFF §0) | [`docs/AUDIT-2026-06-01.md`](./docs/AUDIT-2026-06-01.md) |
| 🧰 **Codex 用法/老毛病** · 怎么让 codex:codex-rescue 不 hang | [`docs/CODEX-NOTES.md`](./docs/CODEX-NOTES.md) |
| 📦 **待办合同** · 独立可丢给 agent 的任务包(C1–C7) | [`docs/contracts/`](./docs/contracts/) |
| 📌 新版精简规格 · 当前单一真相源 | [`docs/lean-os/README.md`](./docs/lean-os/README.md) |
| 🧭 **全功能详解** · 13 域 ×(功能/权限/链路/储存/合规)+ 角色权限矩阵 | [`docs/SYSTEM-FUNCTIONALITY.md`](./docs/SYSTEM-FUNCTIONALITY.md) |
| 🇸🇬 **薪酬合规** · CPF/levy/SDL/quota 官方费率 + 缴纳流程 | [`docs/SG-PAYROLL-COMPLIANCE.md`](./docs/SG-PAYROLL-COMPLIANCE.md) |
| 🖨️ **POS 打印/钱箱本地代理**(桌面外壳) | [`pos-agent/README.md`](./pos-agent/README.md) |
| 📋 旧全盘计划 · 仅作历史参考 | [`docs/MASTER-PLAN.md`](./docs/MASTER-PLAN.md) |
| 📊 当前进度 | [`docs/PROGRESS.md`](./docs/PROGRESS.md) |
| 📝 合同 (Agent 任务包) | [`contracts/`](./contracts/) |
| ⚙️ Backend API | [`api/`](./api/) |
| 🎨 Frontend | [`web/`](./web/) |

---

## Stack

- **Runtime**: Cloudflare Workers + Hono (TypeScript)
- **Frontend**: Next.js 15 + Tailwind 4 + shadcn/ui + PWA
- **Database**: Cloudflare D1 (SQLite · 边缘零延迟)
- **Cache/KV**: Cloudflare KV
- **Storage**: Cloudflare R2
- **Queue**: Cloudflare Queues
- **i18n**: next-intl (zh-CN / en / ms / ta · Sonnet 并行翻译)
- **Auth**: JWT + WebAuthn (Face ID / biometric)

## Deploy

- **API**: `api.salon-os.leonardchow.work`
- **Web**: `salon-os.leonardchow.work`
- 所有资源在 Joe 的 Cloudflare account `f41aba71244aebf80643767410bb1dfc`

## Runtime (self-hosted · 当前实际运行)

除上面的 Cloudflare 部署目标外, 系统当前以**自托管**方式跑在 leonardpc(`ssh leopc`, Ubuntu), 数据+计算全本机, 不依赖 CF D1。三个 `systemd --user` 服务:

| 服务 | 进程 | 端口 | 职责 |
|---|---|---|---|
| `salon-api` | `wrangler dev --local`(Miniflare 本地 D1) | 8787 | 全部业务 API |
| `salon-web` | `next start` | 3100 | 前端 |
| `salon-pos-agent` | `node`(纯 Node, 零依赖) | 19911 | 小票打印 / 钱箱(本地硬件) |

真实数据已同步(茂日 CF D1 → 本地 lean 表):**35,229 客户 / 317 员工 / 300,986 订单 / 13 法人 / 17 店**。
改 web 后必 `rm -rf .next` 干净重建。运行栈细节见 [`docs/SYSTEM-FUNCTIONALITY.md`](./docs/SYSTEM-FUNCTIONALITY.md) §13。

## Capabilities (built · 已建并真机验证)

| 能力 | 入口 / 文档 |
|---|---|
| **收银/订单** 下单(幂等键)→收款→结单→退款/作废;钱/卡多表 `DB.batch` 原子, 储值卡归属+余额预校验 | `api` · `web/(web)/cashier` |
| **支付集成(provider 无关)** `checkout`→PSP adapter(mock/hitpay/stripe, env 激活)→`webhooks/:provider` 验签→自动结单;换 PSP 只写一个 adapter | `routes.ts registerPayments` · 文档 §5 |
| **POS 硬件外壳** 本地代理 `/print` `/drawer/open`(ESC/POS, 驱动 mock/network/system), `bun --compile` 出 Win/Mac/Linux 单文件 | [`pos-agent/`](./pos-agent/) |
| **薪酬合规(SG)** CPF(OW 顶 S$8,000 + Table1/2/3)、外劳 levy(服务业边际分档 T1/T2/T3, DRC 35%)、SDL、S Pass $650 — 官方费率 | [`docs/SG-PAYROLL-COMPLIANCE.md`](./docs/SG-PAYROLL-COMPLIANCE.md) |
| **HR 数据门禁** `GET /api/payroll/readiness` 跑薪前逐员工查必备字段, 缺啥红牌 | `routes.ts` |
| **缴纳/对账摘要** `GET /api/payroll/runs/:id/statutory` 出 CPF EZPay 摘要 + levy 对账 + SDL + 各截止日 | `routes.ts` |
| **合规报表** GST-F5 / IR8A / CPF 真后端聚合 | `web/(web)/reports/{gst,compliance}` |

## Current Product Direction

Build the internal multi-store operating system directly: appointments, POS,
member cards, staff, attendance, commission, payroll, CPF/SDL/levy, audit and
reports. Do not expand this into a generic external SaaS platform.

The active spec is [`docs/lean-os/`](./docs/lean-os/).

## Work Model

Claude (PM / builder) + 5 并行设计 Agent（Sonnet）+ 3 并行 i18n Agent。Joe 做商业决策 + 数据采集 + UAT。
详见 [`docs/MASTER-PLAN.md §11`](./docs/MASTER-PLAN.md#11-agent-工作分工合同)。

## Development

```bash
pnpm install                   # once — installs api/ + web/ + shared/

# web (Next.js 15 + Tailwind 4 + shadcn/ui · Claude Design)
pnpm -F web dev                # → http://localhost:3000 → /zh-CN/login
pnpm -F web build              # production Next.js build
pnpm -F web preview            # opennext + wrangler preview
pnpm -F web deploy:dry         # wrangler deploy --dry-run (no upload)
pnpm -F web deploy             # push to salon-os.leonardchow.work

# api (Hono worker)
pnpm -F @salon-os/api dev      # wrangler dev
pnpm -F @salon-os/api deploy   # wrangler deploy
```

Design tokens live in `web/src/app/globals.css` (source: [`docs/DESIGN-SYSTEM.md`](./docs/DESIGN-SYSTEM.md)).
Shared domain types in [`shared/types/index.ts`](./shared/types/index.ts).
Foundation rundown: [`contracts/FOUNDATION-DELIVERABLES.md`](./contracts/FOUNDATION-DELIVERABLES.md).

## License

Private · All rights reserved · Joe Chow 2026
