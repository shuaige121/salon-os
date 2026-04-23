# Contract C0 · Monorepo + CF Infra

**执行方**：Claude (我自己 · 不分包)
**工期**：~30 min
**依赖**：无（可立刻开工）

## Scope

1. Monorepo 结构
2. CF Worker + KV + R2 + DNS provision
3. Placeholder deploy（hello world）验证链路
4. wrangler.toml / package.json / tsconfig 配齐
5. GitHub repo push

## 目录结构

```
salon-os/
├── api/              Hono Worker (TypeScript)
│   ├── src/
│   │   ├── index.ts
│   │   ├── env.ts
│   │   ├── lib/
│   │   ├── routes/
│   │   └── db/
│   ├── wrangler.toml
│   ├── tsconfig.json
│   └── package.json
├── web/              Next.js 15 + Tailwind + shadcn/ui PWA
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── lib/
│   │   └── i18n/
│   ├── next.config.ts
│   ├── wrangler.toml
│   ├── tsconfig.json
│   ├── tailwind.config.ts
│   └── package.json
├── shared/           共享 TS types
│   └── types/
├── docs/             项目文档
├── contracts/        Agent 合同
├── .gitignore
├── pnpm-workspace.yaml
└── README.md
```

## CF Resources (via `/cf` skill)

```
Worker:    salon-os-api    →  api.salon-os.leonardchow.work
Worker:    salon-os-web    →  salon-os.leonardchow.work
KV:        SALON_OS_TOKENS
KV:        SALON_OS_CACHE
R2:        salon-os-imports
R2:        salon-os-docs
R2:        salon-os-receipts
DNS:       salon-os.leonardchow.work (proxied)
DNS:       api.salon-os.leonardchow.work (proxied)
```

**DB**: 由 Joe 自行在 CF 面板 provision（D1 / Hyperdrive+Supabase / Neon 任选）· 完成后给我 connection info

## 验收

- `curl https://api.salon-os.leonardchow.work/health` → `{"ok":true}`
- `curl https://salon-os.leonardchow.work/` → 登录页 200
- git 推到私有 GitHub repo

## 产出物交给后续 agent

- `shared/types/` 初版 schema types（domain types）
- `web/src/components/ui/` shadcn 基础组件
- `web/src/app/[locale]/layout.tsx` app shell
- `web/src/lib/i18n/` zh-CN / en / ms / ta 框架
- `contracts/FOUNDATION-DELIVERABLES.md` 交接清单
