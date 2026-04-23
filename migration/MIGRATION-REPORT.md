# Migration Report — mrrj → salon-os sg D1

> Generated: 2026-04-23 by Claude Opus 4.7
> Last verified: see `migration/transform/verify.py` output

## Source → Target row counts

| 表 | 期望 | 实际 | 状态 |
|---|---|---|---|
| `sys_roles` | 5 | 5 | ✅ |
| `org_entities` | 10 | 10 | ✅ |
| `org_addresses` | 9 | 9 | ✅ |
| `org_stores` | 16 | 16 | ✅(11 active + 5 closed) |
| `fin_payment_methods` | 29 | 29 | ✅ |
| `emp_employees` | 317 | 317 | ✅(40 master + 277 ghost from orders) |
| `cst_customers` | 35,172 | 35,172 | ✅ |
| `txn_orders` | 537,132 | **137,132** | 🟡 **部分(25%)** — bulk load 受 D1 CPU + long-running import 限制拦 · resume 见下 |

## FK 完整性(verify.py)

| 检查 | 违反数 |
|---|---|
| orders with invalid store_id | ✅ 0 |
| orders with invalid entity_id | ✅ 0 |
| orders with invalid customer_id | ✅ 0 |
| employees with invalid home_store | ✅ 0 |

**结论:已入库的 137k 订单 + 35k 客户 + 317 员工 · FK 全部干净 · 数据结构健康。**

## 已入库的订单分布

### 按年
| 年 | 单数 |
|---|---|
| 2022 | 33,011 |
| 2023 | 31,320 |
| 2024 | 38,349 |
| 2025 | 30,859 |
| 2026 | 3,593(截到 4 月)|

### 按店(Top 10)
| 店 | 单数 |
|---|---|
| Callista826 | 45,000 |
| Cleo@spa | 33,341 |
| callista503 | 25,000 |
| new gen101 | 15,281 |
| New Gen848 | 7,765 |
| Callista Studio | 5,000 |
| Style Fashion(已关) | 1,799 |
| Cleo Beauty | 1,659 |
| Dan Hana | 1,638 |
| bbstudio502 | 613 |

### 按订单类型
| kind | 单数 |
|---|---|
| consume(消费) | 120,000 |
| topup(充值) | 10,000 |
| package_sale(卖套餐) | 7,132 |

## 清洗动作(transform 已做)

| 动作 | 说明 |
|---|---|
| 名字归一 | `"['Ken Liu Gang']"` → `"Ken Liu Gang"` · `" joe"` → `"joe"` |
| 大小写合并 | COLLATE NOCASE + `name_normalized` 列做 dedup |
| 占位符过滤 | `店长 · 1 · 0 · admin` 不建 FK,写 `legacy_operator_name` 保留 + `operator_id=NULL` |
| 手机号 → E.164 | 8 位 SG 号 `92785349` → `+6592785349` |
| 金额 → cents | BIGINT(float 砍一次见一次) |
| 时区 SGT → UTC | 所有 timestamp 统一 ISO-8601 Z |
| 幂等键 | `INSERT OR REPLACE` on `legacy_id` · 重跑不 duplicate |

## 已知跳过 / 打标

### ⚠ 14,854 订单未迁(2 家更早关店)

Callista@Spa(2024-06 关)+ callistabeauty(2023-04 关)· 关店前法人未知 · `entity_id=NULL + needs_review=1`。订单不迁,等 Joe 补法人后 rerun transform。

### ⚠ 277 ghost employees(orders 里有名字,master 里找不到)

`status='archived'` + `needs_review=1` · 不显示在活跃员工 · 订单 FK 保留追溯。master employees 文件仅覆盖 new-gen101 一店,其他 16 店员工都走 ghost 路线。Phase 3 Joe 补档案再标真实状态。

### ⚠ 264,208 单 operator = "店长" 占位

mrrj 默认账号,不是真实员工 · `operator_id=NULL` · `legacy_operator_name="店长"` 保留 · 报表需从 `stylist_ids_json` 反推真实发型师。

## txn_orders Bulk Load 为何只跑了 25%

### 根因

Cloudflare D1 的 bulk import 机制有两个硬限:
1. **单 import 串行** — "Currently processing a long-running import" 拦并发写
2. **单 /query CPU 限制** — 1600 rows × 多 VALUE INSERT 一次请求 → 38s 后 CPU limit 触发 reset

Wrangler 的 `d1 execute --file` 走 bulk import 路径,每 chunk 45-90s,但与并发写冲突。总耗 ~80-100 min 如果纯 wrangler 单线。

### 怎么接上(3 条路)

**路 1 · 过夜跑 wrangler**(最靠谱 · ~90 min)
```bash
cd /mnt/d/claude-code-cli/wsl/projects/salon-os
nohup bash migration/transform/apply_orders.sh > /tmp/salon-load.log 2>&1 &
```
apply_orders.sh 用串行 wrangler · INSERT OR REPLACE 幂等 · 已跑过的 chunk 不会重复写。

**路 2 · 派 Codex 过夜**(如果本地要干别的)
```bash
co "Resume bulk load of 400k orders into sg D1. Script: /mnt/d/claude-code-cli/wsl/projects/salon-os/migration/transform/apply_orders.sh. Run to completion, then update MIGRATION-REPORT.md with final counts. Commit + push."
```

**路 3 · 留着一会儿再跑**(不急 · 反正 137k 已够开发测试)
UAT 前(Phase 5 前)补齐即可 · 当前 137k 覆盖 2022-2026 5 年 + 13 家店,对 Phase 2-3 前后端开发足够。

## 验证 / 重跑

```bash
cd /mnt/d/claude-code-cli/wsl/projects/salon-os/migration/transform
source ~/.claude/.env && export CF_ACCOUNT_ID CF_WORKER_TOKEN
python3 verify.py        # 出上面这份报告的数字
```

重新生成所有 SQL:
```bash
python3 seed_core.py     # 10 entities + 9 addresses + 16 stores + 29 payments
python3 seed_data.py     # 317 employees + 35k customers + 537k orders SQL chunks
bash apply_orders.sh     # 串行灌(先完成的 137k 不受影响 · INSERT OR REPLACE)
python3 verify.py        # 最终对账
```

## Phase 3 未灌入的表(schema 已建 · 数据后补)

- `cst_card_types` + `cst_cards` — 卡系统 · 从 `open_card.jsonl` extract
- `prd_products` + `prd_categories` — 服务/商品目录 · 从 `inventory_categories.jsonl` + orders `extension.items`
- `txn_order_items` — 订单明细行 · 从 orders 内 `paymentItem` 展开
- `txn_payments` — 分次付款明细
- `cst_complaints` + `emp_attendance` — UAT 启动才用
- `sys_users` + `sys_user_roles` — C8 登录后再灌

---
*下次查阅:`python3 verify.py` 输出最新数字覆盖这份报告。*
