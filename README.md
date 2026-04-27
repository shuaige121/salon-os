# Salon OS

> SG 美业连锁 17 店 / 6 品牌自建 SaaS · 替代中国茂日软件 Pro (mrrjvip)

**Owner**: Joe Chow · **Start**: 2026-04-22 · **Target MVP**: 8-10 周

---

## Quick Links

| 看什么 | 去哪 |
|---|---|
| 📌 新版精简规格 · 当前单一真相源 | [`docs/lean-os/README.md`](./docs/lean-os/README.md) |
| 📋 旧全盘计划 · 仅作历史参考 | [`docs/MASTER-PLAN.md`](./docs/MASTER-PLAN.md) |
| 📊 当前进度 | [`docs/PROGRESS.md`](./docs/PROGRESS.md) |
| 🧭 合并来源索引 | [`docs/MERGED-SOURCES.md`](./docs/MERGED-SOURCES.md) |
| 🗂️ 计划状态 | [`docs/planning/`](./docs/planning/) |
| 📝 合同 (Agent 任务包) | [`contracts/`](./contracts/) |
| ⚙️ Backend API | [`api/`](./api/) |
| 🎨 Frontend | [`web/`](./web/) |
| 🕷️ Data Workers | [`workers/`](./workers/) |
| 🧪 Lite specs | [`docs/lite/`](./docs/lite/) |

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
pnpm install                   # once — installs root workspace api/ + web/ + shared/

# web (Next.js 15 + Tailwind 4 + shadcn/ui · Claude Design)
pnpm -F web dev                # → http://localhost:3000 → /zh-CN/login
pnpm -F web build              # production Next.js build
pnpm -F web preview            # opennext + wrangler preview
pnpm -F web deploy:dry         # wrangler deploy --dry-run (no upload)
pnpm -F web deploy             # push to salon-os.leonardchow.work

# api (Hono worker)
pnpm -F @salon-os/api dev      # wrangler dev
pnpm -F @salon-os/api deploy   # wrangler deploy

# data workers (nested workspace merged from salon-workers)
pnpm -C workers install
pnpm -C workers typecheck
pnpm -C workers deploy:scraper
pnpm -C workers deploy:api
```

Design tokens live in `web/src/app/globals.css` (source: [`docs/DESIGN-SYSTEM.md`](./docs/DESIGN-SYSTEM.md)).
Shared domain types in [`shared/types/index.ts`](./shared/types/index.ts).
Foundation rundown: [`contracts/FOUNDATION-DELIVERABLES.md`](./contracts/FOUNDATION-DELIVERABLES.md).
Merged source map: [`docs/MERGED-SOURCES.md`](./docs/MERGED-SOURCES.md).

## License

Private · All rights reserved · Joe Chow 2026
