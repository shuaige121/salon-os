# Data Pipeline — mrrj → salon-os

> 如何把 mrrj 历史数据搬进 sg D1,以及未来新数据如何自动流入。

## 一图看全

```
┌─── Sources ─────────────────────────────────────────┐
│                                                     │
│  ① 历史 dump (03-data/*.jsonl · 一次性)             │
│  ② mrrj API scraper (每日,目前 2/12 endpoint 活)   │
│  ③ 手动 Excel 导出(UAT 兜底 · 每周)                │
│                                                     │
└──────────────────┬──────────────────────────────────┘
                   │
                   ↓
         R2: salon-os-imports/raw/pending/<table>/<YYYY-MM-DD>_<chunk>.jsonl
                   │
                   ↓  (cron nightly 02:00 SGT)
                   │
         migration/transform/*  (幂等 upsert)
            · normalize 名字/金额/时区
            · map mrrj storeId → org_stores
            · legacy_id = 幂等键,再跑不重复
            · 失败写 transform_log + 告警
                   │
                   ↓
            sg D1 (production)
```

## 历史导入(一次性 · 已完成)

源:`C:\Users\LEONARD\Desktop\salon-system\03-data\`(Joe 本机导出)· 20MB members + 734MB orders。

```bash
cd migration/transform

# 1. 生成 seed SQL(16 stores + 10 entities + 29 payment methods)
python3 seed_core.py              # → out/00_seed_core.sql

# 2. 生成 employees + customers + orders SQL (chunked)
python3 seed_data.py              # → out/10_employees_*.sql · out/20_customers_*.sql · out/30_orders_*.sql × N

# 3. 灌进 sg D1(remote)
bash apply_orders.sh              # wrangler d1 execute --file × N · ~60-80min for 537k orders
wrangler d1 execute sg --remote --file=out/00_seed_core.sql
wrangler d1 execute sg --remote --file=out/10_employees_01.sql
wrangler d1 execute sg --remote --file=out/20_customers_01.sql

# 4. 验证
CF_WORKER_TOKEN=... python3 verify.py     # 检查 row counts + FK integrity + 按年/店/类型切片
```

## 日增量(未来 · Phase 3 启用)

`api/src/cron.ts` 里跑 `scheduled` handler,每天 02:00 SGT:

1. 调 migration/scraper Worker(爬 mrrj 当日数据 → R2 `raw/pending/<table>/<YYYY-MM-DD>_<chunk>.jsonl`)
2. 调 transform Worker(读 `raw/pending/` 未处理文件 → upsert sg D1 + 写 `sys_transform_log`，成功后搬到 `raw/processed/`)
3. 失败走 microsoftwebhook 通知 Joe

> 注:10/12 mrrj endpoint 已挂(系统升级中 · 404)。UAT 期推 staff 双系统录单,scraper 仅对账兜底。

## 手动兜底

任何时候从 mrrj UI 导出 Excel → 转 JSONL → 丢 R2:
```bash
aws s3 cp manual-export.jsonl s3://salon-os-imports/raw/pending/consume/2026-05-01_001.jsonl --endpoint=https://<account>.r2.cloudflarestorage.com
```
cron 下次跑自动处理。

## 幂等性保证

所有 mrrj-imported 表都有 `legacy_id` 列:
- `org_stores.legacy_id = mrrj storeId`
- `emp_employees.legacy_id = mrrj employeeId`(master)· ghost 员工 `emp_ghost_<sha1>`
- `cst_customers.legacy_id = mrrj memberId`
- `txn_orders.legacy_id = mrrj orderId`
- `fin_payment_methods.legacy_id = mrrj paymentMethodName`

INSERT OR REPLACE 以 `id` 为主键去重,同一条数据跑 10 次结果一样。

## 已知边界

1. **10 mrrj endpoint 挂了**:historical dump 有完整 orders(558k),但 scraper 当前只能拿到 stores + commissions。
2. **2 家历史关店无法人映射**:Callista@Spa(2024)+ callistabeauty(2023)· 订单不进,`org_stores.entity_id=NULL + needs_review=1`
3. **14,854 订单 skip**:storeId 在 mrrj 有记录但对应关店 entity 未知,暂不迁(`30_orders` skip 明细在 migration_report.md)
4. **employees 名字→ID 模糊匹配**:placeholder `店长`(264k 单)= `legacy_operator_name` 保留,`operator_id=NULL`

## sys_transform_log 表(已启用)

```sql
CREATE TABLE IF NOT EXISTS sys_transform_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id          TEXT NOT NULL,
  source_key      TEXT NOT NULL,          -- R2 key
  endpoint        TEXT,
  records_in      INTEGER,
  records_written INTEGER,
  records_skipped INTEGER,
  errors_json     TEXT,                   -- JSON array
  started_at      TEXT NOT NULL,
  finished_at     TEXT,
  status          TEXT NOT NULL           -- running | ok | partial | failed
);
```
已在 schema v1.1 中落表，供 ingest / transform run 直接写入。
