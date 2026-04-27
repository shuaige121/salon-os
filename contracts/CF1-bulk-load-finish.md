# CF1 · Bulk Load Finish(续灌 400k + 14,854 单关店)

> **谁做**:Codex(过夜)· 1-2h prep + 15-30 min 实际跑
> **依赖**:CF0 完成(native binding pipeline 活)· **S1 完成**(2 家关店 entity 已补占位)
> **目标**:sg D1 的 txn_orders 从 137,132 → **551,986**(原 537,132 + 14,854 单关店),追加 order_items + cards + products

## 背景

historical dump(03-data/*.jsonl)已经在本地,schema 已建。CF0 搭好了 R2+Worker 管道。CF1 只需要:
1. 把剩下的 JSONL 分批上传到 R2
2. 触发 ingest
3. 顺便补 cards / products / order_items

## Input

- 03-data 路径:`/mnt/c/Users/LEONARD/Desktop/salon-system/03-data/`
- 当前 D1 orders:137,132
- 缺口:~400k 订单 + 完整 order_items + cards + products 数据

## Steps

### 1. 上传 orders 全量(幂等覆盖已有)
```bash
cd /mnt/d/claude-code-cli/wsl/projects/salon-os/migration/transform
python3 seed_data.py --format=jsonl      # 输出 out-jsonl/orders/*.jsonl
bash upload_to_r2.sh orders
```

### 2. 触发 ingest(或等 cron)
```bash
curl -X POST -H "x-ingest-token: $INGEST_SECRET" https://api.salonosg.com/ingest
```

### 3. 补其他表(order_items / cards / products)

同样模式 · 写 `seed_order_items.py` / `seed_cards.py` / `seed_products.py`:
- 从 `orders/consume.jsonl` 的 `paymentItem` + `extension.items` 展开 order_items
- 从 `orders/open_card.jsonl` 建 cards + card_types
- 从 `inventory_categories.jsonl` + orders items 汇总 products + categories

### 4. 验证
```bash
source ~/.claude/.env && export CF_ACCOUNT_ID CF_WORKER_TOKEN
python3 migration/transform/verify.py
```

Expect:
- txn_orders ≥ 537,000 · FK 0 violation
- txn_order_items ≥ 800,000(每单 ~1.5 items 均摊)
- cst_cards ~= 35,000(每会员 ~1 张卡)
- prd_products ≥ 5,000

## 验收标准

1. ✅ `txn_orders` COUNT = 551,986(± 20 robust 误差) · 含 14,854 单关店
2. ✅ `txn_order_items` COUNT > 800k
3. ✅ `cst_cards` COUNT > 20k
4. ✅ `prd_products` COUNT > 5k
5. ✅ FK integrity verify 0 violations(所有 spot-check)
6. ✅ verify.py 输出 slice table(by year / by store / by kind)写进 `migration/MIGRATION-REPORT.md`
7. ✅ commit:`migration: bulk load complete · 537k orders + items + cards + products`

## Codex 任务提示词

```
Repo: /mnt/d/claude-code-cli/wsl/projects/salon-os
Goal: Complete bulk historical data load to sg D1 via R2+Worker pipeline (CF0).
Files to write:
- migration/transform/seed_order_items.py
- migration/transform/seed_cards.py
- migration/transform/seed_products.py
- migration/transform/upload_to_r2.sh
- migration/transform/trigger_ingest.sh

Acceptance: txn_orders ~537k · order_items > 800k · cards > 20k · products > 5k · verify.py returns 0 FK violations · commit + push · update MIGRATION-REPORT.md with final numbers.

Constraints:
- Source: /mnt/c/Users/LEONARD/Desktop/salon-system/03-data/
- Schema fixed: api/db/schema.sql
- Entity/store mapping fixed: docs/ENTITIES-STORES.md + migration/transform/mappings.py
- INSERT OR REPLACE + legacy_id idempotent
- Upload to R2 via aws CLI or `wrangler r2 object put`
- Trigger ingest via POST /ingest with INGEST_SECRET
```

## 非目标

- 不处理 refunds / card_refund / sales_return / withdrawal(Phase 3 再做)

## 2026-04-24 Scope 扩展(Joe 拍板)

- 2 家更早关店(Callista@Spa 2024 · callistabeauty 2023)**不再跳过** · S1 已把这 2 家 store 挂到占位 entity(Joe 名下 · `needs_review=1`)
- 之前跳过的 **14,854 单** 订单现在纳入灌库范围
- `seed_data.py` 需移除 `entity_id IS NOT NULL` 的 filter(若有) · 按 store_id → entity_id mapping 跑
- 验收目标订单数:**551,986**(原 537,132 + 14,854)
- order_items / cards 对应扩展

## Blocker watch

如果上传后 ingest 报错 / 超时 → 检查 Worker 日志(`wrangler tail salon-os-api`)· 不要 kill 后台 D1 operation 避免 DO reset。
