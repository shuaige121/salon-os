# Salon Workers — Cloudflare 边缘爬虫 + API

每日自动爬 mrrjvip → 存 D1 + R2 → API Worker 提供 HTTPS 查询。

## 资源清单（已 provision，在 joe 的 CF account `f41aba71...`）

| 资源 | 名称 / ID | 用途 |
|---|---|---|
| D1 | `salon` / `cc4ea6f1-90cd-49b7-8076-01744ca43dc2` | 结构化 SQL，members / orders / stores |
| KV TOKENS | `684ca1d2...` | 缓存 mrrj JWT（有效期间内复用） |
| KV WECOM | `8003e47a...` | 兼容保留 |
| R2 | `salon-import-backups` | 每日原始 JSONL 备份 |
| R2 | `salon-staff-docs` | 员工资料 / 合同 PDF |
| Queue | `salon-scrape-jobs` | 爬虫任务调度 |

## 目录

```
salon-workers/
├── scraper/         Cron + Queue consumer Worker
│   ├── wrangler.toml
│   ├── src/
│   │   ├── index.ts       Cron entry + HTTP trigger
│   │   ├── consumer.ts    Queue consumer (1 job = 1 endpoint × 1 store × 1 day)
│   │   ├── mrrj.ts        Login + API client
│   │   └── types.ts
│   └── migrations/        D1 schema
├── api/             Public HTTPS API Worker
│   ├── wrangler.toml
│   └── src/index.ts       GET /stats / /members / /orders
├── seed/
│   └── import-existing.ts One-off 导入 558k 历史订单
└── README.md
```

## 每日流程

```
02:00 SGT  cron fires in scraper/src/index.ts
  → login to mrrjvip (cached JWT in KV TOKENS if fresh)
  → enqueue 192 jobs (12 endpoints × 16 stores × yesterday)
  → each job processed by consumer in parallel (CF Workers Queue)
  → each record written to:
     - R2 salon-import-backups/yyyy-mm-dd/<endpoint>/<storeId>.jsonl
     - D1 orders table (upsert by 单据号)
  → after all done: materialized views refresh
```

## 部署步骤

```bash
cd /mnt/d/salon-workers

# 1. 迁移 D1 schema
cd scraper
npx wrangler d1 migrations apply salon --remote

# 2. 设置 mrrj 凭据 secrets（凭据从 1Password / 本地 .env 取，绝不进仓库）
npx wrangler secret put MRRJ_MOBILE       # 交互输入
npx wrangler secret put MRRJ_PASSWORD     # 交互输入
npx wrangler secret put CRON_SECRET       # 任意 UUID，防止 HTTP 强制触发被乱调

# 3. 部署 scraper
npx wrangler deploy

# 4. 部署 API
cd ../api
npx wrangler deploy

# 5. 灌现有 558k 历史订单（一次性）
cd ../seed
npx tsx import-existing.ts
```

## 手动触发（测试）

```bash
# 给 scraper 发 HTTP 强制 run
curl -X POST https://salon-scraper.<your-subdomain>.workers.dev/run \
  -H "Authorization: Bearer $CRON_SECRET"
```

## 监控

```bash
# 实时日志
npx wrangler tail salon-scraper

# D1 查询
npx wrangler d1 execute salon --remote --command "SELECT count(*) FROM orders"
```

---
*Last updated: 2026-04-22*
