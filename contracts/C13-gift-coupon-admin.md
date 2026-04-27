# C13 · 礼品 + 优惠券管理(会计端)

> **谁做**:Sonnet Agent F · 2-3h
> **依赖**:C9 · **S1 schema v1.2** · C8 (permissions.ts 必须有 `coupon.*` / `gift.*` keys)
> **范围**:4 页会计/老板用的管理界面 + schema 新增 4 表

## 为什么单独开一个合同

礼品和优惠券本质 **等于钱**(发出去 = 减少营收 / 挂应付)。Joe 要求:
- POS 端所有员工可用(消费侧 · 在 C2)
- 管理端只有 **finance/boss** 能碰(创建/发放/作废)· 审计全留

所以这个模块不能塞到 C2 / C6 里 · 独立一个合同,审计严一档。

## Schema 新增(加到 S1 或 migration 0004)

```sql
-- 礼品卡 / 礼品类型
CREATE TABLE IF NOT EXISTS prd_gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gift_code TEXT UNIQUE NOT NULL,          -- 可发给客户的兑换码
  gift_type TEXT NOT NULL,                 -- 'physical' | 'service' | 'cash'
  name TEXT NOT NULL,
  face_value_cents INTEGER NOT NULL,       -- 面值(= 钱)
  cost_cents INTEGER NOT NULL DEFAULT 0,   -- 成本(物理礼品)
  entity_id INTEGER REFERENCES org_entities(id),  -- 发行法人(影响入账)
  issued_by INTEGER NOT NULL REFERENCES sys_users(id),  -- 创建人
  issued_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT,                         -- NULL = 永不过期
  status TEXT NOT NULL DEFAULT 'active',   -- 'active' | 'redeemed' | 'revoked' | 'expired'
  redeemed_by_customer_id INTEGER REFERENCES cst_customers(id),
  redeemed_order_id INTEGER REFERENCES txn_orders(id),
  redeemed_at TEXT,
  revoked_by INTEGER REFERENCES sys_users(id),
  revoked_reason TEXT,
  revoked_at TEXT
);
CREATE INDEX idx_gift_status ON prd_gifts (status, entity_id);

-- 优惠券模板(发放一批时复用)
CREATE TABLE IF NOT EXISTS prd_coupon_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_prefix TEXT NOT NULL,               -- 'NEWYEAR2026'
  name TEXT NOT NULL,
  discount_type TEXT NOT NULL,             -- 'pct' | 'cents'
  discount_value INTEGER NOT NULL,
  min_order_cents INTEGER DEFAULT 0,
  max_discount_cents INTEGER,              -- pct 类型的封顶
  valid_from TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  applicable_entity_ids TEXT,              -- JSON array · NULL = 全部
  applicable_service_ids TEXT,             -- JSON array · NULL = 全部
  max_total_issued INTEGER,                -- 这批最多发多少张
  created_by INTEGER NOT NULL REFERENCES sys_users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  status TEXT NOT NULL DEFAULT 'active'    -- 'active' | 'paused' | 'revoked'
);

-- 实际发给个人的优惠券实例
CREATE TABLE IF NOT EXISTS prd_coupon_instances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template_id INTEGER NOT NULL REFERENCES prd_coupon_templates(id),
  coupon_code TEXT UNIQUE NOT NULL,        -- prefix + random suffix
  assigned_customer_id INTEGER REFERENCES cst_customers(id),  -- NULL = 未发放
  issued_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  issued_by INTEGER NOT NULL REFERENCES sys_users(id),
  redeemed_order_id INTEGER REFERENCES txn_orders(id),
  redeemed_at TEXT,
  status TEXT NOT NULL DEFAULT 'active'    -- 'active' | 'redeemed' | 'revoked' | 'expired'
);
CREATE INDEX idx_coupon_instance_customer ON prd_coupon_instances (assigned_customer_id, status);

-- 审计日志(独立表 · 单独 query 抽审计)
CREATE TABLE IF NOT EXISTS sys_gift_coupon_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,                    -- 'gift.create' | 'gift.revoke' | 'coupon.create_template' | 'coupon.issue_batch' | 'coupon.revoke' 等
  actor_user_id INTEGER NOT NULL REFERENCES sys_users(id),
  actor_role TEXT NOT NULL,                -- snapshot · 防角色后期改
  subject_type TEXT NOT NULL,              -- 'gift' | 'coupon_template' | 'coupon_instance'
  subject_id INTEGER NOT NULL,
  amount_cents INTEGER,                    -- 金额影响(发出 = 负 · 作废 = 正)
  metadata TEXT,                           -- JSON
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_gc_audit_actor_time ON sys_gift_coupon_audit (actor_user_id, created_at);
CREATE INDEX idx_gc_audit_subject ON sys_gift_coupon_audit (subject_type, subject_id);
```

> 注:上面 4 表可以并到 S1 的 v1.2 patch 里(减少 migration 数量) · 或单开 0004_v1_3_gifts_coupons.sql。Codex 执行 S1 时可自行合并。

## 交付 4 页(路径 `web/src/app/admin/`)

1. `/admin/gifts` 礼品卡列表 + 过滤(active/redeemed/revoked) + 新建 + 批量发 + 作废
2. `/admin/gifts/new` 建礼品(面值 + 过期 + entity) · 生成 gift_code · 预览发给客户的链接 / QR
3. `/admin/coupons` 优惠券模板列表 + 新建 + 批量发实例 + 作废
4. `/admin/coupons/issue` 批量发放(选 template + 选客户分群 + 生成 instances + 发 WhatsApp[C3 接口挂钩])

## 权限 Guard

所有 4 页打 `requireAllOf([coupon.create, gift.create])` · 或更细粒度按 C8 permissions.ts:
- 查看列表 = `coupon.view` / `gift.view`(finance+)
- 创建 = `coupon.create` / `gift.create`(finance+)
- 作废 = `coupon.revoke` / `gift.revoke`(finance+)
- 批量发(影响大) = `coupon.issue_batch`(finance+ · 可选二次确认 boss 签字)

## 验收

1. ✅ 4 页 RBAC 死守 · staff/manager 直接 403
2. ✅ 任何 create/revoke/issue 动作写 `sys_gift_coupon_audit` 一行 · 有 amount_cents 影响
3. ✅ 批量发 UI 支持选"所有活跃会员" / "休眠 90 天会员" / "生日当月会员"等分群
4. ✅ 发放后生成的 coupon_code 能在 C2 `/cashier/new/coupon-redeem` 正常应用(fixture 联调)
5. ✅ 作废的礼品 / 优惠券 POS 端应用时显示 `已作废` 红字
6. ✅ `/reports/audit`(C5)能搜到这些审计记录(subject_type 筛选)
7. ✅ commit:`feat(admin): C13 · gift + coupon admin(finance/boss)`

## 非目标

- 不做 POS 消费侧的应用逻辑(在 C2)
- 不做会员端查看自己的券(在 C3)
- 不做"赠送礼物给客户"的 WhatsApp 发送实装(C3 接 WA Cloud API 后接)
