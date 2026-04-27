# C10 · Products + Categories Ingest

> **谁做**:Codex · 1-2h
> **依赖**:CF0 pipeline 完成

## 目标

把 `prd_categories` + `prd_products` 表灌满数据(schema 已建),数据来自:
1. `03-data/inventory_categories.jsonl`(商品目录原始)
2. `03-data/orders/consume.jsonl` 每单 `extension.items`(服务名提取)
3. `03-data/orders/open_card.jsonl` `moneyMealCardName`(套餐名)

## Steps

```python
# migration/transform/seed_products.py
# 1. 读 inventory_categories.jsonl → 生成 prd_categories + prd_products rows
# 2. 扫 orders.consume.extension.items → 推出现在的服务名（dedup）→ 补 prd_products
# 3. 扫 orders.open_card/package_sale → 推出套餐名 → 补 prd_products with kind='package'
# 4. 输出 out-jsonl/products/*.jsonl 和 out-jsonl/categories/*.jsonl
# 5. bash upload_to_r2.sh products categories
# 6. curl POST /ingest
```

## Kind 分类规则

| 源 | kind | category |
|---|---|---|
| inventory_categories.jsonl 里 type=retail | `retail` | 对应 category |
| inventory_categories.jsonl 里 type=service | `service` | 对应 category |
| orders.extension.items 里含"剪发/染/烫/洗" | `service` | `Hair` |
| orders.extension.items 里含"护肤/美甲" | `service` | `Beauty` |
| orders.open_card.moneyMealCardName(套餐)| `package` | `Package` |

## 验收

1. ✅ prd_categories 至少 100 行
2. ✅ prd_products 至少 5000 行
3. ✅ 每 product 有 `entity_id` + `store_id`(group-wide = null)
4. ✅ `kind` 分布:service ~60% · retail ~30% · package ~10%
5. ✅ FK 0 violation · verify.py 验
6. ✅ commit:`migration: seed prd_products + prd_categories · C10`
