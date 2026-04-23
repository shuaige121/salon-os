# Migration · MRRJ → Salon OS

> 一次性 / 对账用工具。从老系统 **茂日软件 Pro (mrrjvip)** 把 17 店历史数据搬到 `sg` D1。
>
> Source: 原 `shuaige121/mrrj-migration` 仓库(已归档 · 2026-04-23)。

## 目录

```
migration/
├── scraper/              每日爬 mrrj Worker (CF Workers + Queue + Cron)
│   ├── src/
│   │   ├── mrrj.ts         mrrj API client (login + JWT + 12 endpoints)
│   │   ├── consumer.ts     Queue consumer (1 job = 1 endpoint × 1 store × 1 day)
│   │   ├── index.ts        Cron entry + HTTP trigger
│   │   ├── md5.ts          mrrj 凭据哈希
│   │   └── types.ts
│   ├── migrations/
│   │   └── 0001_init.sql   D1 schema (stores/employees/members/orders/...)
│   └── wrangler.toml       (bind to `mrrj-salon` D1 · legacy · do NOT bind to `sg`)
├── seed/                 一次性 558k 订单 + 35k 会员 + 17 店导入
│   ├── build_seed.py       707-file SQL generator (主力)
│   ├── gen_inserts.py      (legacy · 已废弃)
│   ├── run_seed.sh         bash runner · 40-110 min
│   ├── schema.sql          完整 10 表 schema
│   └── import-existing.ts  D1 HTTP API 版 importer
├── SEED_PLAN.md          导入流程规划
└── .env.example
```

## 注意

- **`seed/sql/` 707 个 SQL 文件 1.1GB 由 `build_seed.py` 生成,不进 git**(见根 `.gitignore`)
- **scraper 和 salon-os api 用不同 D1**:scraper 写 legacy `mrrj-salon`,salon-os 写新 `sg`。scraper 只读快照 → 对账源
- **`auth.ts` 没搬过来**:原 repo 的 `api/src/auth.ts` 只是静态 Bearer token 校验,**不是用户 login**。salon-os 的用户认证走 C8 合同(WebAuthn + JWT + Argon2id),独立实现

## 什么时候用

| 阶段 | 用什么 |
|---|---|
| Phase 5 UAT dual-run 对账 | `scraper/`(每天同步 mrrj 快照到 legacy D1,salon-os 新交易对比 diff) |
| Phase 6 cutover 前历史灌库 | `seed/build_seed.py` + `run_seed.sh` 一次性灌入 `sg` D1(需改 schema 映射到 salon-os 新表名) |
| 日常 | 不用。migration 是工具,不是运行时。salon-os api 独立。 |

---

*Moved from shuaige121/mrrj-migration on 2026-04-23.*
