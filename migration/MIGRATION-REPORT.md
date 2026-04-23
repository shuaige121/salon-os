# Migration Report — mrrj → salon-os sg D1

> Generated: 2026-04-23 · Load run by Claude Opus 4.7

## Source → Target row counts

| 源(mrrj dump) | 目标 sg D1 表 | 源行数 | 入库行数 | 丢失/标记 |
|---|---|---|---|---|
| (hard-coded 11 entities) | `org_entities` | 10 | 10 | — |
| (hard-coded 9 addresses) | `org_addresses` | 9 | 9 | — |
| (hard-coded 16 stores) | `org_stores` | 16 | 16 | 5 `status=closed` · 2 `entity_id=NULL + needs_review` |
| `consume.jsonl paymentMethodDesc distinct` | `fin_payment_methods` | 29 | 29 | — |
| `employees_new-gen101.jsonl` | `emp_employees` master | 40 | 40 | 29 active · 11 resigned |
| (derived from orders) | `emp_employees` ghost | — | 277 | 全部 `status=archived + needs_review=1`(因为 employees dump 只覆盖 new-gen101 一店,其他店员工从 orders 名字提取) |
| `members_ALL_enterprise.jsonl` | `cst_customers` | 35,181 | 35,172 | 9 行被跳过(空 memberId 或字段缺失) |
| `orders/consume + topup + open_card + package_sale` | `txn_orders` | 551,986 | 537,132 | 14,854 skipped: `storeId` 在 mrrj 但对应 store 的 `entity_id=NULL`(即 Callista@Spa + callistabeauty 两家历史关店) |

## 数据清洗(transform.py 做了什么)

| 动作 | 数量 | 说明 |
|---|---|---|
| 名字归一(strip brackets / 连续空格) | 全员 | `"['Ken Liu Gang']"` → `"Ken Liu Gang"` · `" joe"` → `"joe"` |
| 大小写合并(COLLATE NOCASE) | 全员 | `"joe"` == `"Joe"`(存原名,用 `name_normalized` 索引) |
| 占位符过滤 | `店长 · 1 · 0 · admin` | 不建员工 FK,写 `legacy_operator_name` 保留原文本 + `operator_id=NULL` |
| 手机号 → E.164 | 全员 + 会员 | 8 位 SG 号 `92785349` → `+6592785349` |
| 金额 → cents | 全 orders | `paymentAmount 500.0` → `gross_cents 50000` |
| 时区 SGT → UTC | 全 orders | `"2022-01-08 14:51:21"` (SGT) → `"2022-01-08T06:51:21Z"` |
| 幂等主键 | 全表 | `INSERT OR REPLACE` + `legacy_id` unique,重跑不 duplicate |

## 已知跳过 / 打标

### ⚠ 14,854 订单未迁(Callista@Spa + callistabeauty 2023-2024 关店)

- 两家店 `entity_id=NULL + needs_review=1`(法人不明,订单不进)
- 保留 `org_stores` 行做历史参考,订单若需要可后期手动挂 entity 后重跑 transform

### ⚠ 277 ghost employees(仅 orders 里有名字,master 里找不到)

- `status='archived'` · 不显示在活跃员工列表
- 订单里指到他们的 `operator_id / cashier_id / stylist_ids_json` 仍然可追溯
- Phase 3 时由 Joe 补档案或标记离职

### ⚠ 264,208 单 operator = "店长" 占位

- `operator_id=NULL` · `legacy_operator_name="店长"`
- 这是 mrrj 默认账号,不是真实员工
- 报表需从 `serviceEmployeeName` 反推真实发型师

## FK 完整性(verify.py 跑出)

*(填空,verify.py 跑完后补具体数字)*

| 检查 | 期望 | 实际 |
|---|---|---|
| orders with invalid store_id | 0 | _ |
| orders with invalid entity_id | 0 | _ |
| orders with invalid customer_id | 0 | _ |
| employees with invalid home_store | 0 | _ |

## 按年 / 按店 / 按类型切片

*(verify.py 输出插这)*

## 未迁入表(Phase 3+)

以下表 schema 已建但暂无数据:

- `cst_card_types` + `cst_cards` — 卡系统,从 `open_card.jsonl` extract,Phase 3 做
- `prd_categories` + `prd_products` — 服务/商品目录,从 `inventory_categories.jsonl` + orders 内 items 提取
- `txn_order_items` — 订单明细行,从 orders 内 `paymentItem` 展开
- `txn_payments` — 分次付款明细
- `cst_complaints` + `emp_attendance` — UAT 启动才用
- `sys_users` + `sys_user_roles` — C8 合同交付后再灌

## 如何重跑 / 增量

任何时候(dump 更新、手动修正)重跑:

```bash
cd migration/transform
python3 seed_core.py            # 更新 entities/stores/payments
python3 seed_data.py            # 重新生成 SQL
bash apply_parallel.sh 1 N      # 重灌(INSERT OR REPLACE 幂等)
CF_WORKER_TOKEN=... python3 verify.py   # 验证
```

未来 Phase 3 cron Worker 自动做同样的事,source 从 R2 `raw/YYYY-MM-DD/` 读。

---
*接下来:C8 登录系统建起来后,`sys_users` 表用 Joe + 10 店店长的手机号开号做种子。*
