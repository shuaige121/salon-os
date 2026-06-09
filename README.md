# Salon OS

> SG 美业连锁 17 店 / 6 品牌自建 SaaS · 替代中国茂日软件 Pro (mrrjvip)

**Owner**: Joe Chow · **Start**: 2026-04-22 · **Target MVP**: 8-10 周

---

## Quick Links

| 看什么 | 去哪 |
|---|---|
| 📋 全盘计划 · 单一真相源 | [`docs/MASTER-PLAN.md`](./docs/MASTER-PLAN.md) |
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
- **i18n**: next-intl (zh-CN / en · ms / ta 在 roadmap)
- **Auth**: 现状为 mock session (localStorage · C8 前占位)。真实 JWT + server-side RBAC 随自托管后端落地，WebAuthn 生物识别在 roadmap。

## Deploy

- **Web / 销售页 / 帮助站**: `salonosg.com`（`sample.` / `sales.` / `help.` 子域 · CF Workers + opennext）
- **API**: 迁移中 → 自托管在 `leonardpc` (Ubuntu · 192.168.50.173)，经 Cloudflare Tunnel 暴露为 `api.salonosg.com`；原 `api.salon-os.leonardchow.work` 为 placeholder，将下线
- 所有 CF 资源在 Joe 的 Cloudflare account `f41aba71244aebf80643767410bb1dfc`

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
