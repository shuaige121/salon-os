# C12 · Cards + Card Transactions Ingest

> **谁做**:Codex · 2h
> **依赖**:C0 + CF0

## 目标

把 `cst_card_types`(卡种目录)+ `cst_cards`(每客户办的卡)+ 卡流水(充值/消耗)灌库。

## 数据源

- `members_ALL_enterprise.jsonl`:每个 member 有 `moneyMealBalance` + `moneyMealNames`(他们持有的卡种)
- `orders/open_card.jsonl`:开卡订单(每次开卡 → 新建 `cst_cards` 行)
- `orders/topup.jsonl`:充值订单(→ `cst_cards.paid_balance_cents` 增加 · txn_orders 已记)
- `orders/consume.jsonl` where moneyMealCardId != null:消耗订单(→ balance 减少)

## Steps

```python
# migration/transform/seed_cards.py

# 1. card_types · 从 members.moneyMealNames distinct + open_card.moneyMealCardName
#    每种卡建 1 行 cst_card_types · 按品牌/店分
# 2. cst_cards:
#    - 从 open_card orders 建(每单 1 卡 · 关联 customer + card_type + issued_at)
#    - 初始余额 = paymentAmount(real money)+ extension.giftAmount(promo)
# 3. 回算当前余额(可选简化:直接用 members.moneyMealBalance 作 snapshot)
#    - 精确算:SUM(topup) - SUM(consume where card match) = 当前
#    - 粗算:members 档案的 balance 字段直接用
# 4. 不建 cst_card_transactions 单独表(流水已在 txn_orders)
```

## 验收

1. ✅ `cst_card_types` ~30-50 行(主要品类:卡金卡 · 套餐卡 · 储值卡)
2. ✅ `cst_cards` ~35k(每会员 ~1 张,部分 2 张)
3. ✅ 每 card 有 `customer_id`(FK) + `card_type_id`(FK) + `issuing_store_id`
4. ✅ `paid_balance_cents + gift_balance_cents` SUM ≈ members.moneyMealBalance SUM(±1%)
5. ✅ FK 0 violation
6. ✅ commit:`migration: seed cst_cards + card_types · C12`

## 注意

- 旧系统部分卡"多店通用"(可跨 Callista826 和 callista studio beauty 用,因为同实体)
- 新 schema 已支持:`cst_cards.issuing_store_id` 是"首发店",但消耗不限(在 txn_orders 里查实际哪个店用)
