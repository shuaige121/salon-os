# Salon OS Lite — API Contract

> 核心 endpoint 的完整 request / response / error / scope 合同。每个 endpoint 自足可读，前端和 agent 不用跳 doc 反查。
>
> 姐妹 doc：[DESIGN.md](./DESIGN.md) · [UI-SPEC.md](./UI-SPEC.md)

---

## 0. 全局约定

### 0.1 Auth / Session
- 所有 `/api/*`（除 `/api/auth/login` / `/api/health`）要求 Auth.js cookie session
- 无 session → `401 Unauthorized` body `{ "error": "UNAUTHORIZED", "message": "请先登录" }`
- session 无 `must_change_password=1` 通行；`=1` 时所有非 `/api/auth/change-password` endpoint 一律 `409` body `{ "error": "MUST_CHANGE_PASSWORD" }`

### 0.2 Scope 模型（所有业务 endpoint）
- JWT 里携带 `user.id / user.role / user.home_store_id / user.scopes[]`（`scopes` = `user_roles` 展开）
- `role ∈ ['boss','finance']` → 全局 scope，可传 `?storeId=<id>` 任意选择，或不传聚合全部
- `role ∈ ['manager','staff']` → `scope_store_id = user.home_store_id`，**忽略 query `?storeId`**（即使传也不生效，服务端覆盖）
- 写 path（POST/PATCH）同理：manager/staff 的写入 target `store_id` 必须 = `user.home_store_id`，否则 `403 SCOPE_MISMATCH`
- finance 只读几乎所有业务，`/cashier` 相关写 endpoint 对 finance 一律 `403 ROLE_FORBIDDEN`

### 0.3 错误码统一
| HTTP | error 码 | 含义 |
|---|---|---|
| 400 | `BAD_INPUT` | body schema 校验失败；`details` 列 zod 错 |
| 401 | `UNAUTHORIZED` | 未登录 |
| 403 | `ROLE_FORBIDDEN` | 角色没权限访问此 path |
| 403 | `SCOPE_MISMATCH` | 角色可访问 path 但 store scope 不符 |
| 404 | `NOT_FOUND` | 资源不存在 |
| 409 | `DUPLICATE_SN` / `MUST_CHANGE_PASSWORD` / `CONFLICT` | 状态冲突 |
| 422 | `PAYMENT_NOT_BALANCED` / `BUSINESS_RULE` | 业务规则违反 |
| 429 | `RATE_LIMITED` | KV rate limit |
| 500 | `INTERNAL` | 服务端错，日志有 traceId |

统一 body：
```json
{ "error": "<CODE>", "message": "人读文案（i18n 依据 zh-CN / en）", "details": { /* 可选字段级错 */ }, "traceId": "<uuid>" }
```

### 0.4 Money / Time
- 所有金额 = `*_cents` (BIGINT)，SGD × 100，避免浮点
- 所有时间 = ISO-8601 UTC（例 `'2026-04-24T14:30:45.123Z'`），前端按 SGT (+8) 显示
- `business_date`（订单）= `date(transaction_at, '+8 hours')` STORED，用于日历聚合

### 0.5 Idempotency
- 所有写 endpoint 接受 `Idempotency-Key` header（UUID），24h 内同 key 返回首次结果（缓存在 KV）
- 重复 `POST /orders` 必须用同 key，否则会 `409 DUPLICATE_SN`

---

## 1. `POST /api/orders` — 收银提交订单（最复杂）

### Method / Path / Auth
- `POST /api/orders`
- Auth: session required
- Role: `boss` / `manager` / `staff`（**finance 禁止**，返回 `403 ROLE_FORBIDDEN`）

### Request headers
```
Content-Type: application/json
Idempotency-Key: <uuid-v4>         # required
```

### Request body schema
```jsonc
{
  "customer_id": "cst_abc123",              // string|null; null = 走单散客
  "store_id": "str_xyz",                    // required; manager/staff 必须 = home_store_id
  "kind": "consume",                        // enum: consume|topup|open_card|refund|package_sale|voucher
  "transaction_at": "2026-04-24T06:30:00Z", // ISO UTC; 默认 now
  "items": [                                // required, min 1
    {
      "product_id": "prd_svc_01",           // string|null; null 允许自由项
      "name_snapshot": "染发 - 全头",         // required；落库不可改
      "kind": "service",                    // service|retail|package|coupon_redeem
      "quantity": 1,
      "unit_price_cents": 15000,
      "discount_cents": 0,
      "assigned_stylist_id": "emp_joe",
      "remarks": null
    }
  ],
  "payments": [                             // required, min 1
    {
      "payment_method_id": "pay_cash",
      "amount_cents": 15945,
      "card_id": null,                      // 非 null = 会员卡扣
      "card_balance_type": null,            // 'paid' | 'gift'（card_id 非 null 时必填）
      "reference_no": null                  // PayNow / NETS ref
    }
  ],
  "discount_approval_id": null,             // optional; 折扣申请通过后带入
  "remarks": null,
  "manual_no": null                         // 手写票号（散客 optional）
}
```

### Response 201
```json
{
  "id": "ord_abcdef",
  "order_sn": "X202604240001",
  "business_date": "2026-04-24",
  "transaction_at": "2026-04-24T06:30:00Z",
  "net_cents": 15945,
  "gst_cents": 945,
  "receipt_url": "https://salon-os-receipts.r2.cloudflarestorage.com/ord_abcdef.pdf",
  "created_at": "2026-04-24T06:30:01.234Z"
}
```

### Error codes
| HTTP | code | 触发 |
|---|---|---|
| 400 | `BAD_INPUT` | body zod 校验失败 |
| 403 | `ROLE_FORBIDDEN` | role = finance |
| 403 | `SCOPE_MISMATCH` | manager/staff 的 `store_id ≠ home_store_id` |
| 404 | `CUSTOMER_NOT_FOUND` / `PRODUCT_NOT_FOUND` / `STYLIST_NOT_FOUND` | FK 不存在 |
| 409 | `DUPLICATE_SN` | 同 `Idempotency-Key` 重复且结果不同（并发）|
| 409 | `DISCOUNT_APPROVAL_NOT_APPROVED` | `discount_approval_id` 存在但 status ≠ approved |
| 422 | `PAYMENT_NOT_BALANCED` | `sum(payments.amount_cents) ≠ net_cents + gst_cents`（tolerance 0，精确到 cent — 与附录 B#2 一致） |
| 422 | `CARD_BALANCE_INSUFFICIENT` | `card_id` 付款但余额不够 |
| 422 | `REFUND_EXCEEDS_ORIGINAL` | `kind='refund'` 但退款额 > 原单剩余可退 |

### Scope enforcement
- manager/staff：服务端忽略 body `store_id` 并强制 = `user.home_store_id`（保守主义）
- boss/finance：body `store_id` 原样使用；finance 整条拒绝（403 ROLE_FORBIDDEN）

### SQL outline（Hono handler 伪码）
```ts
// 1. guard: role / scope / body schema
// 2. idempotency: kv.get(`order:${key}`) → 命中直返
// 3. tx begin
// 4. compute per item: line_total_cents = unit_price_cents * quantity - discount_cents
//    gross_cents = sum(items.line_total_cents); gst_rate_bp = entities.gst_rate_bp at transaction_at
//    net_cents = gross_cents - orders.discount_cents
//    gst_cents = round(net_cents * gst_rate_bp / 10000)
//    → items.line_total_cents is computed server-side; client NEVER sends it (security: can't inflate commission)
// 5. insert orders row (status='posted', business_date auto-STORED)
// 6. insert order_items rows
// 7. insert payments rows
// 8. if any card payment: update cards.paid_balance / gift_balance (row lock)
// 9. if discount_approval_id: verify status=approved + not-yet-consumed, mark consumed
// 10. audit_log.insert(action='ORDER_POSTED', target_table='orders', payload={id,sn,net})
// 11. tx commit
// 12. kv.put(`order:${key}`, response, {ttl: 86400})
// 13. queue R2 receipt PDF job (async) → receipt_url returned optimistically
```

---

## 2. `GET /api/members` — 会员列表

### Method / Path / Auth
- `GET /api/members`
- Auth: session required
- Role: all 4 roles (finance 读写, staff/manager 按 scope)

### Request query params
| name | type | required | 说明 |
|---|---|---|---|
| `storeId` | string | ❌ | 仅 boss/finance 生效；manager/staff 强制 home_store |
| `status` | `'active'\|'inactive'\|'blocked'` | ❌ | 默认不过滤 |
| `q` | string | ❌ | 匹配 `full_name` / `phone_e164` / `cards.id`（三匹配，trimmed, LIKE %q%）|
| `page` | int | ❌ | 默认 1 |
| `size` | int | ❌ | 默认 20，max 100 |
| `sort` | `'name'\|'last_visit'\|'consume_count'` | ❌ | 默认 `last_visit` desc |

### Response 200
```jsonc
{
  "rows": [
    {
      "id": "cst_abc",
      "full_name": "林美玲",
      "phone_e164": "+6591234567",
      "gender": "F",
      "birthday": "1985-03-15",
      "home_store_id": "str_callista",
      "home_store_name": "Callista",       // joined 便利字段
      "consume_count": 42,
      "last_visit_at": "2026-04-23T10:15:00Z",
      "status": "active",
      "total_card_balance_cents": 28000    // joined sum(paid+gift active cards)
    }
  ],
  "total": 6123,
  "page": 1,
  "size": 20
}
```

### Error codes
| HTTP | code | 触发 |
|---|---|---|
| 400 | `BAD_INPUT` | `size > 100` 或 `page < 1` |
| 401 | `UNAUTHORIZED` | 无 session |
| 403 | `SCOPE_MISMATCH` | 罕见；scope resolution 失败 |

### Scope enforcement
- boss/finance：`storeId` query param 透传到 WHERE；不传 = 全局聚合
- manager/staff：服务端强制 `WHERE customers.home_store_id = user.home_store_id`，忽略 query `storeId`

### SQL outline
```sql
SELECT c.id, c.full_name, c.phone_e164, c.gender, c.birthday, c.home_store_id,
       s.name AS home_store_name, c.consume_count, c.last_visit_at, c.status,
       COALESCE(SUM(CASE WHEN cd.status='active' THEN cd.paid_balance_cents + cd.gift_balance_cents END), 0) AS total_card_balance_cents
FROM customers c
LEFT JOIN stores s ON s.id = c.home_store_id
LEFT JOIN cards cd ON cd.customer_id = c.id
WHERE 1=1
  AND (:storeId IS NULL OR c.home_store_id = :storeId)
  AND (:status IS NULL OR c.status = :status)
  AND (:q IS NULL OR c.full_name LIKE '%'||:q||'%' OR c.phone_e164 LIKE '%'||:q||'%'
       OR EXISTS (SELECT 1 FROM cards cx WHERE cx.customer_id = c.id AND cx.id LIKE '%'||:q||'%'))
GROUP BY c.id
ORDER BY :sort DESC
LIMIT :size OFFSET (:page - 1) * :size;
```

---

## 3. `POST /api/discount-approvals` — 折扣申请

### Method / Path / Auth
- `POST /api/discount-approvals`
- Auth: session required
- Role: `boss` / `manager` / `staff`（finance 禁止；收银现场发起）

### Request headers
```
Content-Type: application/json
Idempotency-Key: <uuid-v4>       # required（防用户多点"提交"）
```

### Request body schema
```jsonc
{
  "store_id": "str_xyz",                  // required; manager/staff 必须 = home_store_id
  "order_id": null,                       // nullable; 可先批后落单
  "pct": 10,                              // 0-100; 二选一 (pct | discount_cents) 至少一个
  "discount_cents": null,                 // 整数 cents; 二选一
  "reason": "VIP 客户、节日促销",           // required, min 4 chars
  "requested_for_gross_cents": 15000,     // 当时购物车 gross，供 approver 决策参考
  "routed_to_role": "manager"             // optional; 服务端按 policy 可覆盖 (> $100 折扣自动升 boss)
}
```

### Response 201
```jsonc
{
  "id": "dca_abc",
  "status": "pending",
  "routed_to_role": "manager",
  "requested_by": "usr_joe",
  "store_id": "str_xyz",
  "entity_id": "ent_dhg",                 // 服务端从 store 推导
  "pct": 10,
  "discount_cents": 1500,                 // pct 模式下服务端按 gross 算出
  "created_at": "2026-04-24T06:25:00Z",
  "poll_url": "/api/discount-approvals/dca_abc"
}
```

### Polling endpoint `GET /api/discount-approvals/:id`
```jsonc
// 200 OK
{
  "id": "dca_abc",
  "status": "approved",                   // pending|approved|rejected
  "approver_id": "usr_manager1",
  "decided_at": "2026-04-24T06:26:30Z",
  "discount_cents": 1500,
  "pct": 10,
  "rejection_note": null                  // status=rejected 时有值
}
```

### Approve / Reject endpoint `PATCH /api/discount-approvals/:id`
- Role: 必须 ∈ `routed_to_role` 允许的角色集（`'manager'` 允许 manager+boss；`'finance'` 允许 finance+boss；`'boss'` 只 boss）
- Body: `{ "decision": "approve"|"reject", "rejection_note": null|string }`
- 返回同 GET 形状
- 一次性：`status ≠ 'pending'` 再 PATCH → `409 ALREADY_DECIDED`

### Error codes
| HTTP | code | 触发 |
|---|---|---|
| 400 | `BAD_INPUT` | `pct` 和 `discount_cents` 都空；reason < 4 字符 |
| 403 | `ROLE_FORBIDDEN` | finance 创建；或批准时角色不在 routed_to_role 允许集 |
| 403 | `SCOPE_MISMATCH` | `store_id ≠ home_store_id`（manager/staff）|
| 404 | `NOT_FOUND` | GET/PATCH 时 id 不存在 |
| 409 | `ALREADY_DECIDED` | PATCH 时 status ≠ pending |

### Scope enforcement
- 创建：同 orders，manager/staff store 强制
- 批准：approver 必须有 `store_id` 的 scope（manager 只能批自己店；boss/finance 任何店）
- 查询 inbox：`GET /api/discount-approvals?status=pending` 自动按 approver scope 过滤

### SQL outline
```sql
-- POST
INSERT INTO discount_approvals (id, store_id, entity_id, order_id, requested_by,
                                status, routed_to_role, pct, discount_cents, reason, created_at)
VALUES (:id, :store_id, (SELECT entity_id FROM stores WHERE id=:store_id),
        :order_id, :user_id, 'pending', :routed_to_role, :pct, :discount_cents, :reason, now());

-- PATCH approve/reject
UPDATE discount_approvals
SET status = :decision, approver_id = :user_id, decided_at = now(),
    rejection_note = :note
WHERE id = :id AND status = 'pending';
-- if affected_rows == 0 → 409 ALREADY_DECIDED

INSERT INTO audit_log (actor_user_id, action, target_table, target_id, payload_json, created_at)
VALUES (:user_id, 'DISCOUNT_' || upper(:decision), 'discount_approvals', :id,
        json_object('pct', :pct, 'discount_cents', :discount_cents, 'reason', :reason), now());
```

---

## 4. `GET /api/reports/revenue` — 收入报表

### Method / Path / Auth
- `GET /api/reports/revenue`
- Auth: session required
- Role: `boss` / `finance` / `manager`（staff 禁止，返回 `403 ROLE_FORBIDDEN`）

### Request query params
| name | type | required | 说明 |
|---|---|---|---|
| `storeId` | string | ❌ | boss/finance 可选；manager 强制 home_store |
| `from` | `YYYY-MM-DD` | ✅ | SGT business_date 起 |
| `to` | `YYYY-MM-DD` | ✅ | SGT business_date 止（inclusive） |
| `groupBy` | enum | ✅ | `day\|month\|store\|service\|payment_method\|staff\|topup` |
| `includeRefunds` | bool | ❌ | 默认 `false`；true 则 refund 以负值累计 |
| `kind` | enum | ❌ | filter by order `kind` |

### Response 200 — 多 `groupBy` 模式各一套 row 结构

**common envelope**：
```jsonc
{
  "groupBy": "day",
  "from": "2026-04-01",
  "to": "2026-04-24",
  "storeId": null,
  "rows": [ /* 按 groupBy 形状见下 */ ],
  "totals": {
    "orders": 1234,
    "gross_cents": 45678900,
    "discount_cents": 2000000,
    "net_cents": 43678900,
    "gst_cents": 3057523,
    "refund_cents": 500000,
    "avg_ticket_cents": 35400
  }
}
```

**groupBy = `day`** row:
```jsonc
{ "business_date": "2026-04-24", "orders": 42, "net_cents": 1280000, "consume_cents": 1000000, "topup_cents": 280000, "package_cents": 0, "refund_cents": 0, "avg_ticket_cents": 30476 }
```

**groupBy = `month`** row:
```jsonc
{ "year_month": "2026-04", "orders": 1234, "net_cents": 43678900, /* same breakdown */ }
```

**groupBy = `store`** row:
```jsonc
{ "store_id": "str_callista", "store_name": "Callista", "orders": 420, "net_cents": 15000000, "consume_cents": 12000000, "topup_cents": 3000000, "avg_ticket_cents": 35714 }
```

**groupBy = `service`** row（按 product）:
```jsonc
{ "product_id": "prd_svc_dye", "product_name": "染发", "kind": "service", "orders": 210, "quantity": 210, "net_cents": 4200000, "avg_ticket_cents": 20000 }
```

**groupBy = `payment_method`** row:
```jsonc
{ "payment_method_id": "pay_paynow", "payment_method_name": "PayNow", "orders": 800, "paid_cents": 24000000, "mdr_cents": 120000 }
```

**groupBy = `staff`** row（按 cashier 或 stylist — 以 order_items.assigned_stylist 为准）:
```jsonc
{ "employee_id": "emp_joe", "employee_name": "Joe", "orders": 112, "net_cents": 3360000, "commission_cents": 201600, "avg_ticket_cents": 30000 }
```

**groupBy = `topup`** row（单独统计 topup kind）:
```jsonc
{ "card_type_id": "ct_gold", "card_type_name": "金卡", "topup_orders": 56, "paid_cents": 5600000, "gift_granted_cents": 1120000 }
```

### Error codes
| HTTP | code | 触发 |
|---|---|---|
| 400 | `BAD_INPUT` | `from > to`；范围 > 365 天；groupBy 值非法 |
| 403 | `ROLE_FORBIDDEN` | role = staff |
| 403 | `SCOPE_MISMATCH` | manager 传了别的 storeId（实际会被忽略而非 403，降级友好）|

### Scope enforcement
- boss/finance：`storeId` 生效；`null` = 全部 store aggregate
- manager：强制 = home_store；query 的 `storeId` 忽略

### SQL outline（示例 `groupBy=day`）
```sql
SELECT business_date,
       COUNT(*) AS orders,
       SUM(net_cents) AS net_cents,
       SUM(CASE WHEN kind='consume' THEN net_cents ELSE 0 END) AS consume_cents,
       SUM(CASE WHEN kind='topup' THEN net_cents ELSE 0 END) AS topup_cents,
       SUM(CASE WHEN kind='package_sale' THEN net_cents ELSE 0 END) AS package_cents,
       SUM(CASE WHEN kind='refund' AND :includeRefunds THEN net_cents ELSE 0 END) AS refund_cents
FROM orders
WHERE business_date BETWEEN :from AND :to
  AND status = 'posted'
  AND (:storeId IS NULL OR store_id = :storeId)
  AND (:includeRefunds OR kind <> 'refund')
GROUP BY business_date
ORDER BY business_date ASC;
```

### Cache policy
- 响应 `Cache-Control: private, max-age=60`（1 分钟，同 session 内）
- 大范围（> 90 天）查询走边缘 KV 缓存 5 分钟

---

## 5. `POST /api/me/clock` — 打卡

### Method / Path / Auth
- `POST /api/me/clock`
- Auth: session required
- Role: `staff` / `manager`（boss/finance 不打卡；返回 `403 ROLE_FORBIDDEN`）

### Request headers
```
Content-Type: application/json
Idempotency-Key: <uuid-v4>   # 防重点击
```

### Request body schema
```jsonc
{
  "event_type": "clock_in",          // required: 'clock_in' | 'clock_out' | 'break_start' | 'break_end'
  "store_id": "str_xyz",             // optional; 默认取 user.home_store_id
  "geo_lat": 1.2899,                 // optional
  "geo_lng": 103.8519,               // optional
  "notes": null                      // optional
}
```

### Response 201
```jsonc
{
  "id": 88421,
  "employee_id": "emp_joe",
  "store_id": "str_xyz",
  "event_type": "clock_in",
  "event_at": "2026-04-24T01:15:00Z",      // server UTC now
  "today_status": {                        // 当日派生状态便利字段
    "clocked_in_at": "2026-04-24T01:15:00Z",
    "on_break": false,
    "total_worked_minutes": 0
  }
}
```

### Sister endpoint `GET /api/me/clock/today`
返回当日所有事件 + 派生总工时：
```jsonc
{
  "business_date": "2026-04-24",
  "events": [
    { "event_type": "clock_in", "event_at": "2026-04-24T01:15:00Z" },
    { "event_type": "break_start", "event_at": "2026-04-24T05:00:00Z" },
    { "event_type": "break_end", "event_at": "2026-04-24T05:45:00Z" },
    { "event_type": "clock_out", "event_at": "2026-04-24T10:30:00Z" }
  ],
  "total_worked_minutes": 510,             // 8h30m worked + 45m break excluded
  "total_break_minutes": 45,
  "current_state": "clocked_out"           // not_clocked_in | clocked_in | on_break | clocked_out
}
```

### Error codes
| HTTP | code | 触发 |
|---|---|---|
| 400 | `BAD_INPUT` | event_type 非枚举；重复同 idempotency-key 但 body 不同 |
| 403 | `ROLE_FORBIDDEN` | role = boss / finance |
| 409 | `INVALID_STATE_TRANSITION` | `clock_out` 无对应 `clock_in`；`break_end` 无对应 `break_start`；同一天重复 `clock_in` |

### Scope enforcement
- 服务端强制 `employee_id = user.employee_id`（从 `users.employee_id` 解析），**忽略 body**
- `store_id` 若传且 ≠ `user.home_store_id` → 允许（员工临时到其他店支援），但 audit_log 标记 `cross_store=true` 供 HR review

### State machine 合法转移（服务端校验）
```
not_clocked_in  ──clock_in──▶  clocked_in
clocked_in      ──break_start──▶  on_break
on_break        ──break_end────▶  clocked_in
clocked_in      ──clock_out───▶  clocked_out
clocked_out     （终态）
```
非法转移 → `409 INVALID_STATE_TRANSITION` body `{ "from": "...", "attempted": "..." }`

### SQL outline
```sql
-- state check
SELECT event_type, event_at FROM attendance
WHERE employee_id = :user_emp_id
  AND date(event_at, '+8 hours') = date('now', '+8 hours')
ORDER BY event_at DESC LIMIT 1;
-- derive current_state → validate transition

INSERT INTO attendance (employee_id, store_id, event_type, event_at, geo_lat, geo_lng, notes, created_at)
VALUES (:user_emp_id, :store_id, :event_type, now(), :lat, :lng, :notes, now());

INSERT INTO audit_log (actor_user_id, action, target_table, target_id, payload_json, created_at)
VALUES (:user_id, 'ATTENDANCE_' || upper(:event_type), 'attendance', last_insert_rowid(),
        json_object('store_id', :store_id, 'cross_store', :store_id <> :home_store_id), now());
```

---

## 附录 A. 其他 endpoint 摘要（非 core 5）

以下 endpoint contract 在项目落地时按上述模板补 detail，当前仅枚举：

- `POST /api/auth/login` · `POST /api/auth/logout` · `POST /api/auth/change-password`
- `GET /api/members/search` · `POST /api/members` · `GET /api/members/:id` · `PATCH /api/members/:id` · `GET /api/members/:id/cards` · `GET /api/members/:id/orders`
- `GET /api/orders` · `GET /api/orders/:sn` · `POST /api/orders/:sn/refund` · `POST /api/orders/:sn/void` · `GET /api/orders/:sn/receipt.pdf`
- `GET /api/products` · `GET /api/products/search`
- `GET /api/employees` · `GET /api/employees/:id` · `PATCH /api/employees/:id` · `GET /api/employees/:id/stats` · `GET /api/employees/:id/history`
- `GET /api/reports/staff/performance` · `GET /api/reports/staff/commission` · `GET /api/reports/staff/attendance`（attendance 报表直接 group by employee from 独立表）
- `GET /api/reports/pnl` · `GET /api/reports/gst`（响应 `rate_segments` 支持跨 rate 月份）· `GET /api/reports/cpf`
- `GET /api/me` · `GET /api/me/today` · `GET /api/me/month` · `GET /api/me/clock/today`
- `GET|POST|PATCH /api/settings/{entities,stores,products,payment-methods,card-types,users}`（refine.dev 自动生成，符合 REST 常规）
- `GET /api/stats/overview` · `GET /api/stats/trend` · `GET /api/stats/by-store`
- `GET /api/health` · `GET /api/tenant/summary`

---

## 附录 B. 数据完整性规则（跨 endpoint）

1. **orders.discount_approval_id** 若非空则指向的 row `status` 必须 = `approved` 且 `decided_at` 在 `transaction_at` 之前
2. **payments** `sum(amount_cents)` = `orders.net_cents + gst_cents`（tolerance 0，精确到 cent）
3. **refund 订单** `refund_of_order_id` 指向的原单 `kind ∈ ('consume','package_sale')`；原单剩余可退额 = `original.net_cents - sum(原单所有 refund.net_cents)`
4. **cards** 任何 `paid_balance_cents / gift_balance_cents` 不得为负（服务端 assert）
5. **attendance** 同一 employee 同一天 `clock_in` 至多 1 次；`break_start/break_end` 可多对
6. **entities.gst_rate_bp** 改动必须同时 append `entity_gst_history` 一行（trigger 或 app-level）
7. **discount_approvals** 已 `approved` 且被某 order 引用后，不允许再次用于另一订单（`consumed_at` 字段由 POST /orders 设置；重用 → 409）
