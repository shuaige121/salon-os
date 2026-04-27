# S1 · Schema v1.2 Migration

> 今天(2026-04-24)Joe 拍板后所有 schema 变更一次性落地。下游合同(C2/C5/C6/C8/C13 + CF1)全部依赖这个。

## Scope

单个 migration `api/db/migrations/0003_v1_2_patch.sql` + 更新 `api/db/schema.sql`。本地先 `wrangler d1 migrations apply sg --local` 验证,再 remote apply。

## 变更清单(5 项)

### 1. `sys_settings` 表(POS/投诉/审签阈值运行时配置)

```sql
CREATE TABLE IF NOT EXISTS sys_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,               -- JSON encoded
  value_type TEXT NOT NULL,          -- 'int' | 'str' | 'bool' | 'json'
  scope TEXT NOT NULL DEFAULT 'global',  -- 'global' | 'entity:<id>' | 'store:<id>'
  description TEXT,
  updated_by INTEGER,                -- sys_users.id
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- seed 默认值(Joe 2026-04-24 拍板)
INSERT INTO sys_settings (key, value, value_type, description) VALUES
  ('pos.bank_slip_threshold_cents', '100000', 'int', '大单 bank slip 拍照阈值($1000)'),
  ('pos.auto_sign_threshold_cents', '5000', 'int', '小单 auto-sign 阈值($50)'),
  ('pos.card_signature_threshold_cents', '50000', 'int', '卖卡客户签名阈值($500)'),
  ('complaint.default_sla_hours', '24', 'int', '投诉默认 SLA(小时)'),
  ('discount.approval_tiers', '[{"max_pct":10,"role":"manager"},{"max_pct":30,"role":"finance"},{"max_pct":100,"role":"boss"}]', 'json', 'POS 折扣审批阶梯(按百分比)');
```

读取规则:所有硬编码阈值走 `SELECT value FROM sys_settings WHERE key=?`,禁止代码里 hardcode。

### 2. `org_entities` 加字段(品牌/社媒配置)

```sql
ALTER TABLE org_entities ADD COLUMN brand_name TEXT;
ALTER TABLE org_entities ADD COLUMN fb_page_id TEXT;
ALTER TABLE org_entities ADD COLUMN fb_page_name TEXT;
ALTER TABLE org_entities ADD COLUMN wa_business_account_id TEXT;
ALTER TABLE org_entities ADD COLUMN wa_phone_number_id TEXT;
```

每 entity 独立挂 FB Page 和 WhatsApp Business — SaaS 模式,有的品牌共用一个 Page 就填同一个 `fb_page_id`,独立就各填各的。

### 3. `org_entity_gst_history` 表(GST 时序化)

```sql
CREATE TABLE IF NOT EXISTS org_entity_gst_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_id INTEGER NOT NULL REFERENCES org_entities(id),
  effective_from TEXT NOT NULL,      -- ISO date
  effective_to TEXT,                 -- NULL = 至今
  is_registered INTEGER NOT NULL,    -- 0 | 1
  gst_rate REAL,                     -- 0.07 / 0.08 / 0.09 等 · is_registered=0 时 NULL
  treatment TEXT,                    -- 'add_on' | 'absorbed' · is_registered=0 时 NULL
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (entity_id, effective_from)
);
CREATE INDEX idx_gst_entity_range ON org_entity_gst_history (entity_id, effective_from, effective_to);
```

查询规则:任何涉及 GST 的报表/计算必须按订单 `business_date` 走:

```sql
SELECT is_registered, gst_rate, treatment
FROM org_entity_gst_history
WHERE entity_id = ?
  AND effective_from <= ?
  AND (effective_to IS NULL OR effective_to > ?)
ORDER BY effective_from DESC LIMIT 1;
```

**Seed 初始记录**:10 家 Pte Ltd 先插一行 `is_registered=0, effective_from='2020-01-01', effective_to=NULL`。Joe 在 C6 Settings 页自行补历史(有 GST 的店什么时候注册的 / 什么费率 / add_on 还是 absorbed)。

### 4. `txn_discount_approvals` 表(POS 折扣审批流)

```sql
CREATE TABLE IF NOT EXISTS txn_discount_approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER REFERENCES txn_orders(id),   -- pending 时 NULL
  store_id INTEGER NOT NULL REFERENCES org_stores(id),
  requested_by INTEGER NOT NULL REFERENCES emp_employees(id),
  discount_type TEXT NOT NULL,       -- 'pct' | 'cents'
  discount_value INTEGER NOT NULL,   -- pct 存 1-100 · cents 存实际金额
  original_amount_cents INTEGER NOT NULL,
  final_amount_cents INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- 'pending' | 'approved' | 'rejected' | 'applied'
  approver_role TEXT NOT NULL,       -- 'manager' | 'finance' | 'boss' · 按 settings.discount.approval_tiers 算
  approved_by INTEGER REFERENCES sys_users(id),
  approved_at TEXT,
  rejected_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_disc_approval_status ON txn_discount_approvals (status, store_id);
```

C2 POS 发起 → status=pending → 按折扣百分比路由到对应 role → 批后 status=approved → 订单下单 status=applied。`txn_orders` 挂 `discount_approval_id`(新增字段)。

```sql
ALTER TABLE txn_orders ADD COLUMN discount_approval_id INTEGER REFERENCES txn_discount_approvals(id);
```

### 5. 2 家关店 entity 补占位 + 14,854 单解锁

找出 2 家 entity_id=NULL 的 legacy store(Callista@Spa 2024 · callistabeauty 2023),挂到 Joe 名下占位 entity:

- 如果 Joe 名下已有 entity 适合(如 "Dan Hana Pte Ltd"),直接 UPDATE 这 2 家 store.entity_id
- 如果没有,新建 2 个 placeholder entity: `"Callista@Spa (closed 2024) [placeholder]"` 和 `"callistabeauty (closed 2023) [placeholder]"`,legal_name 先填 Joe 的庄严,`needs_review=1`

具体 SQL 在 migration 里写条件 UPDATE/INSERT。完成后 `contracts/README.md` Known data quirks 第 2 条的"14,854 单不在 D1"失效。这 14,854 单在 CF1 范围内灌库。

## 验收

```bash
cd /mnt/d/claude-code-cli/wsl/projects/salon-os
wrangler d1 migrations apply sg --local   # 本地验证
wrangler d1 migrations apply sg --remote  # 生产 apply

# 验证
wrangler d1 execute sg --remote --command "SELECT COUNT(*) FROM sys_settings;"            # ≥ 5
wrangler d1 execute sg --remote --command "SELECT COUNT(*) FROM org_entity_gst_history;"  # = 10 (每 entity 一行种子)
wrangler d1 execute sg --remote --command "SELECT COUNT(*) FROM txn_discount_approvals;"  # = 0
wrangler d1 execute sg --remote --command "SELECT COUNT(*) FROM org_stores WHERE entity_id IS NULL;"  # = 0 (2 家补完)
wrangler d1 execute sg --remote --command "PRAGMA table_info(org_entities);" | grep fb_page_id  # 有
```

## 边界 / 非目标

- **不写 Worker API endpoint** · 只 schema + seed · 具体 CRUD 在 C2/C6/C8/C13 各自合同里
- **不改已入库订单的 gst_cents** · 老数据保留手动算的值 · 以后报表按 gst_history 重算
- **不迁移 14,854 单** · 那是 CF1 的事 · 本合同只补 entity

## 交付

1. `api/db/migrations/0003_v1_2_patch.sql` · 1 个文件 · 幂等(`CREATE TABLE IF NOT EXISTS` · `ADD COLUMN` 包 try/catch)
2. `api/db/schema.sql` · 同步改到 v1.2(新装环境直接能用)
3. Commit message: `db: schema v1.2 patch · sys_settings + gst_history + discount_approvals + entity branding`
4. 验证命令结果贴到 PR 描述

## 谁做 / 耗时

Codex · 1h · 无依赖 · 完成后 CF1/C2/C5/C6/C8/C13 解锁。
