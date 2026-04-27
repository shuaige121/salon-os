# Salon OS Lite — Design Doc

> 11 店美容 POS 的 lean 重写。核心：**单租户 / 多店 / 4 角色 / 连库 + 公式 + 显示**。
>
> 目标代码量 < 2000 行。用现成模板能用不自建。
> 
> **姐妹 doc**：[UI-SPEC.md](./UI-SPEC.md) — 每个页面的按钮 / 输入 / modal 逐条列出
> **API contract**：[API-CONTRACT.md](./API-CONTRACT.md) — 核心 endpoint 的完整 request/response/error/scope 合同

---

## 0. 整体架构图

```mermaid
graph TB
    subgraph Browser["🖥️ Browser (salonosg.com)"]
        direction TB
        NextUI[Next.js 15 App Router]
        StoreScope[StoreScope Provider<br/>顶栏门店下拉 boss/finance]
        TQ[TanStack Query hooks]
        i18n[next-intl zh-CN / en]
        Shadcn[shadcn/ui + Tailwind v4]
        Charts[Recharts 5 报表]
    end
    
    subgraph Edge["☁️ Cloudflare Edge"]
        direction TB
        WebWorker[salon-os-web worker<br/>Next.js on OpenNext<br/>SSR + middleware]
        APIWorker[salon-os-api worker<br/>Hono routes]
        AuthMid[Auth.js middleware<br/>JWT cookie session]
        Casbin[Casbin policy<br/>role × path × scope]
    end
    
    subgraph Storage["💾 Cloudflare Storage"]
        D1[(D1: salon_os_db<br/>44 物理表<br/>15 逻辑 via Drizzle)]
        R2[(R2: salon-os-receipts<br/>小票 PDF)]
        KV[(KV: TOKENS/CACHE<br/>session + rate limit)]
    end
    
    subgraph Existing["🔁 已有持续运行"]
        Mrrj[🏪 茂日 mrrj<br/>员工实际收银]
        Ingest[Ingest Worker<br/>hourly cron 拉 mrrj]
    end
    
    subgraph Dormant["💤 Phase 3 预留（schema 字段有, UI 未接线）"]
        WANotifier[WhatsApp Notifier<br/>Twilio / Meta API]
        DualSig[双重签名 > $1000]
        CouponInst[Coupon/Gift Instances]
    end
    
    NextUI --> WebWorker
    TQ -->|/api/*<br/>含 ?storeId 注入| APIWorker
    WebWorker -.路由级 guard.-> AuthMid
    AuthMid --> Casbin
    APIWorker -->|Drizzle ORM<br/>schema alias 老表| D1
    APIWorker -->|receipts put/get| R2
    APIWorker -->|session + idempotency| KV
    Mrrj ==字段映射==> Ingest
    Ingest ==hourly==> D1
    APIWorker -.未接线.-> WANotifier
    APIWorker -.未接线.-> DualSig
    APIWorker -.未接线.-> CouponInst
```

**数据流**：
1. 员工在茂日收银 → 茂日 DB 存订单
2. Ingest worker 每小时拉茂日 → D1（`salon_os_db`）
3. salon-os-lite web 读 D1 → 报表 / 会员 / 订单展示
4. salon-os-lite 也支持收银写入 → 但 **员工不用**（D 决策 = 继续用茂日），lite 的写 path 主要是"找 bug"目的

**三层权限**（减到一层）：
- 老项目：middleware + PermissionGuard + api rbac 三处手写 `if role in [...]`
- 新项目：**Casbin policy 一处**，一份 `policy.csv` 定义 `role + path_prefix + action + scope` → middleware 一次查询决定

---

---

## 1. Stack 选择（全部现成模板，零自建基础设施）

| 层 | 选择 | 理由 |
|---|---|---|
| **Web framework** | Next.js 15 (`create-cloudflare@latest --framework=next`) | Cloudflare 官方模板 |
| **API** | Hono on Workers | 继承现项目已验证的 handler |
| **DB** | Cloudflare D1 | 继承现有 44 表数据可迁入 |
| **Admin 面板** | [refine.dev](https://refine.dev) | 自动生成 CRUD 表（members/employees/orders/products 都套） |
| **认证** | [Auth.js (NextAuth)](https://authjs.dev) + D1 adapter | 替代手搓 PBKDF2 + JWT |
| **RBAC** | [Casbin.js](https://casbin.org/docs/supported-languages-casbin-js) + policy model | 替代 PermissionGuard + middleware 双层 |
| **ORM / migrations** | [Drizzle](https://orm.drizzle.team) + D1 driver | 替代手写 SQL |
| **报表 / BI** | [Metabase](https://www.metabase.com) docker 自托管（连 D1 HTTP proxy）或 [Cube.dev](https://cube.dev) | 零 UI 代码出下钻报表 |
| **i18n** | next-intl（保留；现项目已在用） | 继续用 |
| **UI primitives** | shadcn/ui + Tailwind v4 | 保留 |
| **主题** | [tweakcn.com](https://tweakcn.com) 生成 | 不手写 |

---

## 2. 新 Schema（18 张逻辑表，别名映射老 D1 44 物理表）

> **表数量修订（Wave 0 prep, 2026-04-24）**：原稿 "15 张"低估实际需要。Codex 二审指出以下 3 处"被砍"实际业务要用：
> 1. **discount_approvals** — UI-SPEC `/cashier` + map.html 做成独立 `/discount-approvals` endpoint + 审批 workflow（pending/approved/rejected、routed_to_role、requester、approver、polling），非 2 列 inline 能覆盖 → 保留独立表，别名到老 `txn_discount_approvals`
> 2. **attendance** — UI-SPEC `/me/clock` + `/reports/staff/attendance` 要查总工时 / 午休 / 上下班明细；audit_log 反查 = 脏 SQL 灾难 → 保留独立表，别名到老 `emp_attendance`
> 3. **entity_gst_history** — GST 2027 新加坡要从 7% 涨 9%；`entities.gst_rate_bp` (basis points, 700 = 7%) + `gst_rate_effective_from` 存当前，`entity_gst_history` 独立表存时序历史 → 别名到老 `org_entity_gst_history`
>
> 合计 **18 张逻辑表**（core 15 + discount_approvals + attendance + entity_gst_history）。底层 44 物理表不动。

```mermaid
erDiagram
    stores ||--o{ employees : "home_store"
    stores ||--o{ orders : ""
    stores ||--o{ cards : "issued_at"
    stores ||--o{ attendance : ""
    stores ||--o{ discount_approvals : "scope"
    entities ||--o{ stores : ""
    entities ||--o{ orders : "gst_scope"
    entities ||--o{ entity_gst_history : "rate_timeline"
    customers ||--o{ orders : ""
    customers ||--o{ cards : ""
    card_types ||--o{ cards : ""
    orders ||--o{ order_items : ""
    orders ||--o{ payments : ""
    orders ||--o{ orders : "refund_of"
    orders ||--o{ discount_approvals : "optional_link"
    products ||--o{ order_items : ""
    employees ||--o{ order_items : "stylist"
    employees ||--o{ orders : "cashier"
    employees ||--o{ attendance : ""
    payment_methods ||--o{ payments : ""
    cards ||--o{ payments : "balance_used"
    users ||--o{ audit_log : "actor"
    users ||--o{ discount_approvals : "requested_by/approver"
    employees ||--|| users : "has_login"
    roles ||--o{ users : ""
    
    stores { text id PK "UUID" text entity_id FK text name text address text status }
    entities { text id PK "UUID" text name text uen text gst_reg_number int gst_rate_bp "basis points, 700=7%" text gst_rate_effective_from "ISO date" text status }
    entity_gst_history { int id PK text entity_id FK int gst_rate_bp text effective_from text effective_to "nullable = current" text created_at }
    customers { text id PK "UUID" text phone_e164 UK "dedup" text full_name text gender text birthday text home_store_id FK text status }
    employees { text id PK "UUID" text display_name text phone_e164 text post "stylist/cashier/manager" text home_store_id FK int commission_bp "basis points" text status }
    products { text id PK "UUID" text name text kind "service/retail/package" int list_price_cents int cost_cents int commission_bp_override text entity_id FK "null=group" text status }
    payment_methods { text id PK text name text kind "cash/card/paynow/ezlink" int mdr_bp "merchant fee" }
    card_types { text id PK text name int topup_bonus_pct "e.g. 20 means +20 percent" int min_topup_cents }
    cards { text id PK text customer_id FK text card_type_id FK int paid_balance_cents int gift_balance_cents text status text issued_at }
    orders { text id PK "UUID" text order_sn UK "human ref" text entity_id FK text store_id FK text customer_id FK text cashier_id FK text kind "consume/topup/refund" text status "draft/posted/void" text transaction_at int gross_cents int discount_cents int net_cents int gst_cents text payment_method_id FK text refund_of_order_id FK text discount_approval_id FK "optional, null for most" text business_date "STORED generated SGT" text staff_signed_at "DORMANT Phase 3" text staff_signed_by "DORMANT" text manager_signed_at "DORMANT Phase 3" text manager_signed_by "DORMANT" text bank_slip_r2_key "DORMANT >1000 photo" int customer_signed "DORMANT card >=500" }
    order_items { int id PK "autoincrement" text order_id FK text product_id FK text name_snapshot int quantity int unit_price_cents int line_total_cents text stylist_id FK int commission_cents }
    payments { int id PK text order_id FK text payment_method_id FK int amount_cents text card_id FK "if paid with member card" text reference_no }
    discount_approvals { text id PK text store_id FK text entity_id FK text order_id FK "nullable, may precede order" text requested_by FK "sys_users cashier" text approver_id FK "nullable while pending" text status "pending/approved/rejected" text routed_to_role "manager/finance/boss" real pct "0-100 nullable if cents mode" int discount_cents text reason text rejection_note text created_at text decided_at }
    attendance { int id PK text employee_id FK text store_id FK text event_type "clock_in/clock_out/break_start/break_end" text event_at "ISO timestamp UTC" text notes text created_at }
    users { text id PK text login_name UK text employee_id FK "link to emp" text password_hash text must_change_password int text status }
    roles { text id PK "boss/finance/manager/staff" text name }
    user_roles { text user_id FK text role_id FK text scope_store_id FK "null=global for boss/finance" }
    audit_log { int id PK text actor_user_id FK text action text target_table text target_id text payload_json text created_at }
```

**从 44 表砍成 18 逻辑表的去处**（Wave 0 prep 修订 2026-04-24：`discount_approvals` / `attendance` / `entity_gst_history` 改为保留独立表，下面表反映最终决定）：

| 被删 / 合并 / 保留 | 去处 |
|---|---|
| `tenant_id` 列（60+ 处） | 全删。单租户 hardcoded 没意义 |
| `scope_entity_id` 对偶 | 只留 `scope_store_id`；entity 从 store 推导 |
| `org_addresses` | 合并进 `stores.address` TEXT |
| `org_entity_gst_history` | **保留独立表**（别名 `entity_gst_history`）。配合 `entities.gst_rate_bp` + `gst_rate_effective_from` 存当前值，history 表存时序改动。新加坡 GST 2027 要从 7% 涨 9%，不能硬编码 |
| `emp_store_assignments` | 合并进 `audit_log`（转店事件走 audit） |
| `emp_attendance` | **保留独立表**（别名 `attendance`）。UI-SPEC `/me/clock` + `/reports/staff/attendance` 要查总工时 / 午休 / 上下班明细，往 audit_log 塞反查 = 脏 SQL 灾难。字段：`id / employee_id / store_id / event_type (clock_in/clock_out/break_start/break_end) / event_at (timestamp UTC) / notes` |
| `prd_categories` | 砍。用 `products.kind` enum 够用 |
| `sys_settings` | 砍。配置走 wrangler env var |
| `sys_ingest_jobs` / `sys_ingest_files` / `sys_transform_log` | 砍。迁移完毕只保留一次性脚本 |
| `mkt_coupons` / `mkt_gifts` | **占位符方案（决策 C）** — 模板层用 `products.kind IN ('coupon','gift')` 占位；redeem 走 `order_items`（line kind = 'coupon_redeem'）直接扣钱。未来真做 campaign 发放限量再补 `coupon_instances`+`gift_instances` 两张独立表。现不建 |
| `cst_complaints` | 延后。用户反馈靠 WhatsApp，不做 in-app |
| `txn_discount_approvals` | **保留独立表**（别名 `discount_approvals`）。workflow 复杂度（pending → approved/rejected、routed_to_role、requester / approver、UI 端 polling），合进 orders 2 列 inline 不够，UI-SPEC `/cashier` + map.html `/discount-approvals` endpoint 都依赖独立表。orders 只挂可选 FK `discount_approval_id` |
| `legacy_id` / `legacy_name_raw` | 保留在 customers/orders/employees/cards 4 处做迁移溯源，其他表删 |

---

## 2B. 完整 Drizzle 别名映射

> 每张 lite logical 表 ↔ 老 D1 物理列的 1:1 字段清单。忽略 `tenant_id`、`legacy_name_raw`、`needs_review` 这类"lite 不暴露"的列（留在物理表不动但 Drizzle schema 不声明）。类型写 SQLite 原生（D1 = SQLite）。
> 所有 lite 表写 Drizzle 时用 `sqliteTable('<物理表名>', { ... })`；字段名 1:1 与物理列同名除非特别标注。

### 1. customers (alias `cst_customers`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | UUID |
| legacy_id | legacy_id | TEXT | | UK soft | mrrj 溯源 |
| full_name | full_name | TEXT NOCASE | | | |
| phone_e164 | phone_e164 | TEXT | | UK | dedup key |
| email | email | TEXT NOCASE | | | |
| gender | gender | TEXT | | | 'M'/'F'/'other' |
| birthday | birthday | TEXT | | | YYYY-MM-DD |
| birthday_calendar | birthday_calendar | TEXT | | | solar/lunar |
| preferred_lang | preferred_lang | TEXT | | | default 'zh-CN' |
| home_store_id | home_store_id | TEXT | | FK stores.id | |
| joined_at | joined_at | TEXT | | | |
| last_visit_at | last_visit_at | TEXT | | | |
| consume_count | consume_count | INTEGER | | | default 0 |
| source_channel | source_channel | TEXT | | | |
| status | status | TEXT | | | active/inactive/blocked |
| notes | notes | TEXT | | | |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 2. entities (alias `org_entities`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | UUID |
| name | name | TEXT | Y | | |
| uen | uen | TEXT | | UK | Singapore UEN |
| gst_reg_number | gst_reg_number | TEXT | | | IRAS GST 号 |
| gst_rate_bp | gst_rate_bp | INTEGER | | | basis points; 700=7%; 2027 前改 900=9% |
| gst_rate_effective_from | gst_rate_effective_from | TEXT | | | ISO date, 当前 rate 生效日 |
| status | status | TEXT | | | active/archived |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 3. entity_gst_history (alias `org_entity_gst_history`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | INTEGER | Y | PK autoincrement | |
| entity_id | entity_id | TEXT | Y | FK entities.id | |
| gst_rate_bp | gst_rate_bp | INTEGER | Y | | basis points |
| effective_from | effective_from | TEXT | Y | | ISO date |
| effective_to | effective_to | TEXT | | | null = 当前 rate |
| note | note | TEXT | | | "2027 IRAS 调整" 等说明 |
| created_at | created_at | TEXT | | | |

### 4. stores (alias `org_stores`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | UUID |
| entity_id | entity_id | TEXT | Y | FK entities.id | |
| name | name | TEXT | Y | | |
| address | address | TEXT | | | 合并自 org_addresses |
| phone | phone | TEXT | | | |
| status | status | TEXT | | | active/closed/archived |
| opened_at | opened_at | TEXT | | | |
| closed_at | closed_at | TEXT | | | |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 5. employees (alias `emp_employees`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | UUID |
| legacy_id | legacy_id | TEXT | | | mrrj 溯源 |
| display_name | display_name | TEXT NOCASE | Y | | |
| name_normalized | name_normalized | TEXT NOCASE | Y | | 去空格 lower 用于去重 |
| phone_e164 | phone_e164 | TEXT | | | |
| nric_hash | nric_hash | TEXT | | | SHA-256, 不存原值 |
| post | post | TEXT | | | 经理/发型师/assistant/cashier |
| nationality | nationality | TEXT | | | SGP/MYS/CHN/other |
| work_pass | work_pass | TEXT | | | citizen/pr/wp/sp/ep/none |
| home_store_id | home_store_id | TEXT | | FK stores.id | |
| hire_date | hire_date | TEXT | | | |
| termination_date | termination_date | TEXT | | | |
| status | status | TEXT | | | active/resigned/dismissed/archived |
| monthly_base_cents | monthly_base_cents | INTEGER | | | null=commission-only |
| commission_bp | commission_bp | INTEGER | | | basis points, 6%=600 |
| levy_cents_monthly | levy_cents_monthly | INTEGER | | | FWL/月 |
| has_login | has_login | INTEGER | | | 0/1 |
| notes | notes | TEXT | | | |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 6. products (alias `prd_products`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | UUID |
| legacy_id | legacy_id | TEXT | | | |
| entity_id | entity_id | TEXT | | FK entities.id | null=group-wide |
| store_id | store_id | TEXT | | FK stores.id | null=group-wide |
| sku | sku | TEXT | | | |
| name | name | TEXT | Y | | |
| kind | kind | TEXT | | | service/retail/package/coupon/gift |
| list_price_cents | list_price_cents | INTEGER | | | |
| cost_cents | cost_cents | INTEGER | | | COGS retail |
| commission_bp | commission_bp | INTEGER | | | 覆盖员工默认 |
| status | status | TEXT | | | active/archived |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 7. payment_methods (alias `fin_payment_methods`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | |
| name | name | TEXT | Y | | |
| kind | kind | TEXT | | | cash/card/paynow/ezlink/nets |
| mdr_bp | mdr_bp | INTEGER | | | merchant fee basis points |
| status | status | TEXT | | | active/archived |

### 8. card_types (alias `cst_card_types`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | |
| name | name | TEXT | Y | | |
| topup_bonus_pct | topup_bonus_pct | INTEGER | | | 20 = +20% gift |
| min_topup_cents | min_topup_cents | INTEGER | | | |
| validity_days | validity_days | INTEGER | | | 过期天数 null=永久 |
| status | status | TEXT | | | |

### 9. cards (alias `cst_cards`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | |
| legacy_id | legacy_id | TEXT | | | |
| customer_id | customer_id | TEXT | Y | FK customers.id | |
| card_type_id | card_type_id | TEXT | Y | FK card_types.id | |
| issuing_store_id | issuing_store_id | TEXT | | FK stores.id | |
| issued_at | issued_at | TEXT | Y | | |
| paid_balance_cents | paid_balance_cents | INTEGER | | | 真金白银 |
| gift_balance_cents | gift_balance_cents | INTEGER | | | 赠送部分 |
| points_balance | points_balance | INTEGER | | | |
| status | status | TEXT | | | active/expired/refunded |
| expires_at | expires_at | TEXT | | | |
| refunded_at | refunded_at | TEXT | | | |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 10. orders (alias `txn_orders`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | UUID |
| legacy_id | legacy_id | TEXT | | | mrrj orderSn |
| order_sn | order_sn | TEXT | | UK | 人读 ref |
| manual_no | manual_no | TEXT | | | 手写票号 |
| entity_id | entity_id | TEXT | Y | FK entities.id | |
| store_id | store_id | TEXT | Y | FK stores.id | |
| customer_id | customer_id | TEXT | | FK customers.id | null=散客 |
| cashier_id | cashier_id | TEXT | | FK employees.id | |
| operator_id | operator_id | TEXT | | FK employees.id | |
| kind | kind | TEXT | Y | | consume/topup/open_card/refund/package_sale/voucher |
| status | status | TEXT | | | draft/posted/void |
| transaction_at | transaction_at | TEXT | Y | | UTC timestamp |
| gross_cents | gross_cents | INTEGER | Y | | pre-discount |
| discount_cents | discount_cents | INTEGER | | | |
| net_cents | net_cents | INTEGER | Y | | gross - discount |
| gst_cents | gst_cents | INTEGER | | | 税额 |
| paid_balance_used_cents | paid_balance_used_cents | INTEGER | | | 卡 paid 扣 |
| gift_balance_used_cents | gift_balance_used_cents | INTEGER | | | 卡 gift 扣 |
| points_delta | points_delta | INTEGER | | | |
| payment_method_id | payment_method_id | TEXT | | FK payment_methods.id | |
| refund_of_order_id | refund_of_order_id | TEXT | | FK orders.id | 退款链 |
| discount_approval_id | discount_approval_id | TEXT | | FK discount_approvals.id | 可选 |
| business_date | business_date | TEXT | | | STORED GENERATED SGT 日历 |
| staff_signed_at | staff_signed_at | TEXT | | | DORMANT Phase 3 |
| staff_signed_by | staff_signed_by | TEXT | | FK users.id | DORMANT |
| manager_signed_at | manager_signed_at | TEXT | | | DORMANT |
| manager_signed_by | manager_signed_by | TEXT | | FK users.id | DORMANT |
| bank_slip_r2_key | bank_slip_r2_key | TEXT | | | DORMANT >$1000 |
| customer_signed | customer_signed | INTEGER | | | DORMANT |
| remarks | remarks | TEXT | | | |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 11. order_items (alias `txn_order_items`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | INTEGER | Y | PK autoincrement | |
| order_id | order_id | TEXT | Y | FK orders.id | |
| product_id | product_id | TEXT | | FK products.id | nullable 允许自由项 |
| name_snapshot | name_snapshot | TEXT | Y | | 卖时快照 |
| kind | kind | TEXT | | | service/retail/package/coupon_redeem |
| quantity | quantity | INTEGER | | | default 1 |
| unit_price_cents | unit_price_cents | INTEGER | Y | | |
| discount_cents | discount_cents | INTEGER | | | 行内折扣 |
| line_total_cents | line_total_cents | INTEGER | Y | | (unit × qty) - discount |
| assigned_stylist_id | assigned_stylist_id | TEXT | | FK employees.id | |
| commission_cents | commission_cents | INTEGER | | | 预算佣金 |
| remarks | remarks | TEXT | | | |

### 12. payments (alias `txn_payments`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | INTEGER | Y | PK autoincrement | |
| order_id | order_id | TEXT | Y | FK orders.id | |
| payment_method_id | payment_method_id | TEXT | | FK payment_methods.id | |
| amount_cents | amount_cents | INTEGER | Y | | |
| card_id | card_id | TEXT | | FK cards.id | 会员卡付 |
| card_balance_type | card_balance_type | TEXT | | | paid/gift |
| reference_no | reference_no | TEXT | | | PayNow/NETS ref |
| posted_at | posted_at | TEXT | | | default now() |

### 13. discount_approvals (alias `txn_discount_approvals`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | approval_id | TEXT | Y | PK | 老物理列名 approval_id, lite 暴露 id |
| store_id | store_id | TEXT | | FK stores.id | 审批 inbox scope |
| entity_id | entity_id | TEXT | | FK entities.id | finance routing |
| order_id | order_id | TEXT | | FK orders.id | nullable, 可先申请再落单 |
| requested_by | requested_by | TEXT | Y | FK users.id | 收银 cashier |
| approver_id | approver_id | TEXT | | FK users.id | null while pending |
| status | status | TEXT | | | pending/approved/rejected default pending |
| routed_to_role | routed_to_role | TEXT | | | manager/finance/boss default manager |
| pct | pct | REAL | | | 0-100; null if cents mode |
| discount_cents | discount_cents | INTEGER | Y | | 最终审批金额 cents |
| reason | reason | TEXT | | | 申请原因 |
| rejection_note | rejection_note | TEXT | | | |
| decided_at | decided_at | TEXT | | | set on approve OR reject |
| created_at | created_at | TEXT | | | |

### 14. attendance (alias `emp_attendance`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | INTEGER | Y | PK autoincrement | |
| employee_id | employee_id | TEXT | Y | FK employees.id | |
| store_id | store_id | TEXT | | FK stores.id | 当班店 |
| event_type | event_type | TEXT | Y | | clock_in/clock_out/break_start/break_end |
| event_at | event_at | TEXT | Y | | ISO timestamp UTC |
| source | source | TEXT | | | web/mobile/kiosk |
| geo_lat | geo_lat | REAL | | | optional GPS |
| geo_lng | geo_lng | REAL | | | |
| notes | notes | TEXT | | | |
| created_at | created_at | TEXT | | | |

### 15. users (alias `sys_users`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | |
| login_name | login_name | TEXT NOCASE | Y | UK | |
| employee_id | employee_id | TEXT | | FK employees.id | 账号挂员工 |
| password_hash | password_hash | TEXT | | | PBKDF2 |
| must_change_password | must_change_password | INTEGER | | | 0/1 |
| last_login_at | last_login_at | TEXT | | | |
| failed_attempts | failed_attempts | INTEGER | | | 锁定用 |
| locked_until | locked_until | TEXT | | | |
| status | status | TEXT | | | active/frozen/archived |
| created_at | created_at | TEXT | | | |
| updated_at | updated_at | TEXT | | | |

### 16. roles (alias `sys_roles`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | TEXT | Y | PK | 'boss'/'finance'/'manager'/'staff' 字面量 |
| name | name | TEXT | Y | | 中英文展示名 |

### 17. user_roles (alias `sys_user_roles`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| user_id | user_id | TEXT | Y | FK users.id | PK 组合 |
| role_id | role_id | TEXT | Y | FK roles.id | PK 组合 |
| scope_store_id | scope_store_id | TEXT | | FK stores.id | null=global（boss/finance） |

### 18. audit_log (alias `sys_audit_log`)
| lite field | physical column | type | NOT NULL | PK/FK/UK | 备注 |
|---|---|---|---|---|---|
| id | id | INTEGER | Y | PK autoincrement | |
| actor_user_id | actor_user_id | TEXT | | FK users.id | nullable 系统事件 |
| action | action | TEXT | Y | | 动作名 |
| target_table | target_table | TEXT | | | 逻辑表名 |
| target_id | target_id | TEXT | | | |
| payload_json | payload_json | TEXT | | | JSON 字符串 |
| ip | ip | TEXT | | | |
| user_agent | user_agent | TEXT | | | |
| created_at | created_at | TEXT | Y | | append-only WORM |

---

## 2C. 索引要求（部署前创建）

老表已有索引基本够用。lite 写 path 启用前补这几个（如缺）：

- `orders (store_id, business_date, status)` — `/orders` 列表 + 日报
- `orders (customer_id, transaction_at DESC)` — `/members/:id` 订单历史
- `order_items (order_id)` — join
- `payments (order_id)` — join
- `cards (customer_id, status)` — 卡余额查询
- `attendance (employee_id, event_at DESC)` — `/me/clock` + 出勤报表
- `discount_approvals (status, store_id, created_at DESC)` — 审批 inbox
- `discount_approvals (requested_by, status)` — 申请人轮询自己的
- `entity_gst_history (entity_id, effective_from DESC)` — GST 报表按日期 lookup

---

## 3. 页面清单（25 页，vs 当前 107）

### 3.1 Public（无需登录）

| # | Path | 功能 |
|---|---|---|
| 1 | `/login` | 用户名 + 密码登录（Auth.js handle） |
| 2 | `/change-password` | 强制改密码（首次登录） |
| 3 | `/403` | 权限不足友好页 |

### 3.2 Common（所有登录用户）

| # | Path | 功能 |
|---|---|---|
| 4 | `/dashboard` | role-aware home：boss/finance 看 KPI 卡，manager 看本店日报，staff 看"今天档期 + 我的佣金" |

### 3.3 Cashier 收银（staff + manager + boss，**finance 无权限**）

| # | Path | 功能 |
|---|---|---|
| 5 | `/cashier` | 收银主工作台：搜客户 → 加服务/商品 → 选 stylist → coupon/gift apply → 多种支付 split → 提交 → 打印小票 |
| 6 | `/orders` | 订单列表（按 store/date/status 过滤；manager/staff 硬绑自己店） |
| 7 | `/orders/[sn]` | 订单详情 + refund 入口（boss/manager 可退，staff 不能） |

### 3.4 Members 会员（所有角色读；boss/manager 写）

| # | Path | 功能 |
|---|---|---|
| 8 | `/members` | 会员列表（姓名/手机/卡号搜） |
| 9 | `/members/[id]` | 会员详情：个人信息 + 卡余额 + 订单历史 + 备注 |
| 10 | `/members/new` | 新增会员（phone 必填做 dedup） |

### 3.5 Employees 员工（manager+boss+finance 读；boss 写）

| # | Path | 功能 |
|---|---|---|
| 11 | `/employees` | 员工列表 |
| 12 | `/employees/[id]` | 员工详情：基础信息 + 薪资设置 + 本月业绩摘要 |

### 3.6 Reports 报表（boss/finance 全权；manager 看自己店；staff 看自己）

| # | Path | 功能 |
|---|---|---|
| 13 | `/reports/revenue` | 收入报表（day/month/store/service/payment method 下钻） |
| 14 | `/reports/staff` | 员工业绩 + 佣金 + 出勤 |
| 15 | `/reports/pnl` | 店铺 P&L（revenue − COGS − 员工成本 − levy = net） |
| 16 | `/reports/gst` | GST 月报（按 entity） |
| 17 | `/reports/cpf` | 员工 CPF 摘要（按 entity / month） |

> **可选**：#13-#17 用 Metabase 自托管替代，几乎零代码，只写 5 个保存的 Question。

### 3.7 Settings 设置（boss 写；finance 读；manager/staff 无访问）

| # | Path | 功能 |
|---|---|---|
| 18 | `/settings/entities` | 法人 CRUD（refine.dev 自动生成） |
| 19 | `/settings/stores` | 门店 CRUD |
| 20 | `/settings/products` | 服务+零售 产品 CRUD |
| 21 | `/settings/payment-methods` | 支付方式 CRUD |
| 22 | `/settings/card-types` | 卡类型 CRUD |
| 23 | `/settings/users` | 用户 + 角色 CRUD |

### 3.8 Self-service（staff）

| # | Path | 功能 |
|---|---|---|
| 24 | `/me` | 我的档期、佣金、个人信息 |
| 25 | `/me/clock` | 上下班打卡（写 `attendance` 表一行 event，附带 `audit_log` 记录操作） |

---

## 4. 页面导航图（按角色）

```mermaid
graph TB
    Login[/login/]
    
    subgraph Boss["🟣 Boss 全部可见"]
        BDash[/dashboard<br/>KPI 卡]
        BCashier[/cashier]
        BOrders[/orders]
        BMembers[/members]
        BEmp[/employees]
        BReports[/reports/*<br/>all]
        BSettings[/settings/*<br/>all]
    end
    
    subgraph Finance["🟢 Finance"]
        FDash[/dashboard<br/>KPI 卡]
        FOrders[/orders<br/>只读]
        FMembers[/members<br/>只读]
        FEmp[/employees<br/>只读]
        FReports[/reports/*<br/>all read]
        FSettings[/settings<br/>只读]
    end
    
    subgraph Manager["🟡 Manager 本店"]
        MDash[/dashboard<br/>本店日报]
        MCashier[/cashier]
        MOrders[/orders<br/>本店]
        MMembers[/members<br/>本店]
        MEmp[/employees<br/>本店]
        MReports[/reports<br/>本店]
    end
    
    subgraph Staff["🔵 Staff 个人"]
        SDash[/dashboard<br/>今日档期+佣金]
        SCashier[/cashier<br/>限本店]
        SMe[/me]
        SClock[/me/clock]
    end
    
    Login --> BDash
    Login --> FDash
    Login --> MDash
    Login --> SDash
```

---

## 5. 角色权限矩阵

| Path | Boss | Finance | Manager | Staff |
|---|:---:|:---:|:---:|:---:|
| `/dashboard` | ✅ KPI | ✅ KPI | ✅ 本店 | ✅ 个人 |
| `/cashier` | ✅ | ❌ | ✅ 本店 | ✅ 本店 |
| `/orders` | ✅ 全部 | ✅ 全部读 | ✅ 本店 | ✅ 本店读 |
| `/orders/[sn]` refund | ✅ | ❌ | ✅ 本店 | ❌ |
| `/members` | ✅ | ✅ 读 | ✅ 本店写 | ✅ 本店读 |
| `/employees` | ✅ 写 | ✅ 读 | ✅ 本店读 | ❌ |
| `/reports/revenue` | ✅ 全部 | ✅ 全部 | ✅ 本店 | ❌ |
| `/reports/staff` | ✅ 全部 | ✅ 全部 | ✅ 本店 | ✅ 个人 |
| `/reports/pnl` | ✅ | ✅ | ✅ 本店 | ❌ |
| `/reports/gst` | ✅ | ✅ | ❌ | ❌ |
| `/reports/cpf` | ✅ | ✅ | ❌ | ❌ |
| `/settings/*` | ✅ 写 | ✅ 读 | ❌ | ❌ |
| `/me` `/me/clock` | — | — | ✅ | ✅ |

---

## 6. ⚡ 零迁移策略（F 决策后的大拐点）

因为 **F = 复用现有 D1**（沿用老库 `salon_os_db`，不建新库），新代码直接读/写**现有 `salon_os_db` 的老表**。不跑任何迁移 SQL。

**怎么做到的**：Drizzle ORM 允许 schema 里的 entity name ≠ 底层表名。例（18 张别名示意）：

```ts
// shared/schema.ts
import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

// logical name "customers"，实际连老表 cst_customers
export const customers = sqliteTable('cst_customers', {
  id: text('id').primaryKey(),
  phone_e164: text('phone_e164'),
  full_name: text('full_name'),
  // ...
});

// logical name "orders"，实际老表 txn_orders
export const orders = sqliteTable('txn_orders', { /* ... */ });
export const orderItems = sqliteTable('txn_order_items', { /* ... */ });
export const payments = sqliteTable('txn_payments', { /* ... */ });
export const employees = sqliteTable('emp_employees', { /* ... */ });
export const stores = sqliteTable('org_stores', { /* ... */ });
export const entities = sqliteTable('org_entities', { /* ... */ });
export const entityGstHistory = sqliteTable('org_entity_gst_history', { /* ... */ });
export const products = sqliteTable('prd_products', { /* ... */ });
export const paymentMethods = sqliteTable('fin_payment_methods', { /* ... */ });
export const cardTypes = sqliteTable('cst_card_types', { /* ... */ });
export const cards = sqliteTable('cst_cards', { /* ... */ });
export const discountApprovals = sqliteTable('txn_discount_approvals', { /* ... */ });
export const attendance = sqliteTable('emp_attendance', { /* ... */ });
export const users = sqliteTable('sys_users', { /* ... */ });
export const roles = sqliteTable('sys_roles', { /* ... */ });
export const userRoles = sqliteTable('sys_user_roles', { /* ... */ });
export const auditLog = sqliteTable('sys_audit_log', { /* ... */ });
```

**新代码层面看到的是 lite 18 逻辑表**（干净的 API，15 核心 + discount_approvals + attendance + entity_gst_history），**DB 层面**连着老 D1 一张不少（44 张表都还在）。Drop 未用表（`mkt_*` 空的、`sys_ingest_*` 完成后的）可延后做不影响上线。

**好处**：
- 0 数据拷贝 / 不跑任何 ETL / 不建新库
- 现有 ingest worker 茂日→D1 pipeline 不动
- 切回老代码（rollback）只是改一个 deploy 指针
- 员工用茂日 / lite 代码读 D1 / 老 salon-os 也能继续部署做 A/B — 三家共享同一 source of truth

**省略哪些字段**：`tenant_id`（单租户 hardcoded），`scope_entity_id`（只用 `scope_store_id`），`legacy_name_raw`（保留数据但不在 Drizzle schema 暴露）——这些 column 还在物理表，但新代码不 query / 不 update 它们，实际等于不存在。

---

<!--
  Wave 0 prep (2026-04-24): §6B [老数据迁移映射] 已整段移除 (与 §6 零迁移策略 + 决策 F 冲突)。
  原来的 Mermaid flowchart 44 旧表映射到 18 逻辑表, 以及 old-to-lite.sql 概要步骤 (customers / orders / order_items /
  payments / employees / entities / stores / products / cards / users / roles / user_roles / audit_log) 全部作废。
  决策 F 已确认 0 数据拷贝 + 0 once-off script + 0 新 DB 实例, 以 Drizzle 别名复用 salon_os_db 为唯一来源。
  这段 HTML comment 保留只是为了 diff 可追溯,不会渲染, 也不需要任何工程落地。
-->

---

## 7. 工作量估计

| 模块 | 代码量估计 |
|---|---|
| Drizzle schema + migration | 150 行 |
| Hono routes（20 endpoints：members CRUD、orders、cashier submit、reports aggregation） | 400 行 |
| 业务公式（commission、GST、CPF、P&L 计算） | 200 行 |
| Auth.js 配置 + Casbin policy | 80 行 + 30 行 policy |
| refine.dev 页面配置（12 张 CRUD 表） | 150 行配置（每张 ~12 行） |
| 定制页面（`/cashier`、`/dashboard`、`/reports/*` 里不 fit refine 的） | 600 行 |
| i18n keys | ~300 个 key |
| <!-- Wave 0 prep (2026-04-24): removed one-off 数据灌注 step (200 行) — 决策 F 零搬迁, Drizzle alias 直连 salon_os_db --> | |
| **合计** | **~1600 行 + config** |

时间估计：**Codex 一周 + 人在环 review**（vs 当前项目已 3+ 月，20k+ 行，bug 打不完）。

---

## 8. 关键决策需要你拍板

| # | 决策 | 状态 | 选择 |
|---|---|---|---|
| A | 报表是自建还是 Metabase 自托管？ | ✅ 锁定 | **自建**。5 张报表页（revenue / staff / pnl / gst / cpf），每张 ~80 行 Recharts + TanStack Query + SQL aggregation endpoint，合计 ~400 行。网上教程多，agent 能直接抄。不上 Metabase，省 Postgres 镜像 + docker 部署 |
| B | 双重签名 / 大额 > $1000 拍照流程 | ✅ 锁定 | **schema 保留字段但注释掉，UI 不接线**（`staff_signed_at` / `manager_signed_at` / `bank_slip_r2_key` / `customer_signed` 留在 orders 表，标 `-- DORMANT Phase 3`；未来开启直接改代码不改 schema） |
| C | 优惠券/赠送卡 instance 表 | ✅ 锁定 | **占位符方案**：用 `products.kind='coupon'\|'gift'` 兼容；redeem 直接走 `order_items` 算；未来真做 campaign / 限量发放再补 `coupon_instances` + `gift_instances` 两张表 |
| D | 项目定位 / 数据策略 | ✅ 用户明示 | **salon-os-lite = 演示级 sandbox，不是真 POS**。员工继续用茂日 (mrrj) 做真实收银。本项目给老板/员工"随便玩找 bug"。数据策略（以 F 决策为准，见 §6 零迁移）：(a) 老 salon-os 的 ingest worker 持续跑（茂日 → 老 `salon_os_db`）；(b) 新 lite 通过 Drizzle 别名 1:1 读写同一 `salon_os_db`，不建新库也不做 snapshot；(c) lite 写 path 主要为"找 bug"目的，所有 write 走 audit_log + 老表（users / orders / attendance 等）。**没有切换 deadline** — 只有员工主动要求切过来才叫"上线"。老系统永远保留，不设 90 天死线 |
| E | WhatsApp 群发 | ✅ 用户明示 | **占位符，未来会做**。保留 `customers.phone_e164` 字段。代码里抽 `Notifier` 接口（方法 `send(customer_id, template, vars)`），初期实现 `NoopNotifier`（只写 `audit_log`，不发送）；未来换 `WhatsAppNotifier`（Twilio 或 Meta API）直接注入。**不建 `/wa/*` UI 页面**。模板 JSON 放 `shared/notifications/templates/` 预留 |
| F | Worker / D1 / R2 实例 | ✅ 用户明示 | **复用现有**。worker 还是 `salon-os-web` + `salon-os-api`，D1 还是 `salon_os_db`，R2 还是 `salon-os-receipts`。新代码**就地覆盖**现有项目；DNS `salonosg.com` 不切。**不新建**任何 `salon-os-lite-*` 资源。老项目 `/mnt/d/.../salon-os` 目录保留做参考 + 数据源 reference，新代码写 `/home/leonard/salon-os-lite/`，部署时推到现有 worker |

---

## 9. 下一步（等你拍板后）

1. 你选 A-F 选项 → 我更新这个 doc（当前 A-F 全部锁定）
2. `co` 开一个 agent 初始化项目：`npx create-cloudflare@latest salon-os-lite --framework=next`
3. 装 Drizzle + Auth.js + Casbin + refine.dev
4. 写 schema.ts（18 张 alias 映射老表） → 零 migration（F 决策：直连现有 D1）
5. 部署前补索引（见 §2C）；确保老 D1 `discount_approvals` / `attendance` / `entity_gst_history` 3 张物理表已就位
6. 派 agent 按页面清单接 refine CRUD（12 张自动）
7. 手写 `/cashier`、`/dashboard`、`/reports/*` 定制页（5-6 个）
8. 部署 → 自己 curl 走一遍 → 上线

先不动代码。等你看完这个 doc 给反馈。
