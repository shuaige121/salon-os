# C11 · Order Items(订单明细)Ingest

> **谁做**:Codex · 1-2h
> **依赖**:C10(prd_products 存在)· CF0(pipeline)

## 目标

从 mrrj 订单的 `paymentItem` 数组和 `extension.items` 展开每笔交易的明细行,灌到 `txn_order_items`。

## 结构

mrrj 原 order 有:
```json
{
  "id": "...",
  "paymentAmount": 500.0,
  "paymentItem": [
    {"paymentName": "现金", "paymentAmount": 300.0},
    {"paymentName": "卡金", "paymentAmount": 200.0}
  ],
  "extension": {
    "items": ["Hair Cut (剪发)", "Deep Conditioning"]
  }
}
```

→ 拆成:
- `txn_order_items`:1 行 per extension.items 项(服务)
- `txn_payments`:1 行 per paymentItem(拆分支付)

## Steps

```python
# migration/transform/seed_order_items.py
# 1. 扫所有 orders.*.jsonl
# 2. 对每单:
#    - 展开 extension.items 到 txn_order_items
#       · 匹配 prd_products by name(fallback 填 product_id=NULL + name_snapshot 保留)
#       · unit_price_cents = paymentAmount / len(items)(均摊)
#       · assigned_stylist_id = order.operator_id
#    - 展开 paymentItem 到 txn_payments
#       · payment_method_id = fin_payment_methods 查名
#       · amount_cents = paymentAmount * 100
# 3. 输出 jsonl → R2 → ingest
```

## 验收

1. ✅ `txn_order_items` COUNT > 800k(每单均摊 ~1.5 items)
2. ✅ `txn_payments` COUNT > 600k(多数 single payment,少数 split)
3. ✅ product_id FK 填充率 > 70%(剩余走 name_snapshot + product_id=NULL)
4. ✅ 每 order 至少 1 个 order_item · SUM(line_total_cents) = order.net_cents ± 1 cent 舍入
5. ✅ 每 order 至少 1 个 payment · SUM(payment.amount_cents) = order.gross_cents
6. ✅ commit:`migration: seed txn_order_items + txn_payments · C11`
