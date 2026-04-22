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
- **i18n**: next-intl (zh-CN / en / ms / ta · Sonnet 并行翻译)
- **Auth**: JWT + WebAuthn (Face ID / biometric)

## Deploy

- **API**: `api.salon-os.leonardchow.work`
- **Web**: `salon-os.leonardchow.work`
- 所有资源在 Joe 的 Cloudflare account `f41aba71244aebf80643767410bb1dfc`

## Work Model

Claude (PM / builder) + 5 并行设计 Agent（Sonnet）+ 3 并行 i18n Agent。Joe 做商业决策 + 数据采集 + UAT。
详见 [`docs/MASTER-PLAN.md §11`](./docs/MASTER-PLAN.md#11-agent-工作分工合同)。

## License

Private · All rights reserved · Joe Chow 2026
