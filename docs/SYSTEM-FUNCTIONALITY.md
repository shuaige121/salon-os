# Salon OS · 系统功能全景文档

> **生成日期**:2026-05-31　|　**适用**:lean 实现(`api/src/lean/routes.ts` 等)
> **租户**:BB Studio Pte Ltd(新加坡美发连锁,12 店)
> **生成方式**:13 个域 agent 并行深挖真实代码 + 对抗式完整性校验 + 汇总。计数口径与"建了未用"的诚实标注见 **附录 A**。

## 目录

**顶层总览**(系统总览 / 服务端口 / 角色权限矩阵 / 数据流 / 合规 / 安全边界)

**功能域详解**
  1. 1. 认证与多层登录
  2. 2. 工作台与统计
  3. 3. 预约 (Appointments)
  4. 4. 收银与订单
  5. 5. 支付集成(provider 无关)
  6. 6. 会员与储值卡
  7. 7. 考勤与打卡
  8. 8. 提成与薪资 (Commission & Payroll)
  9. 9. 报表与合规
  10. 10. 设置与主数据
  11. 11. POS 硬件外壳(打印 / 钱箱)
  12. 12. 数据层与存储
  13. 13. 基础设施与部署

**附录 A** · 计数口径、未启用对象与已知缺口

---

# 顶层总览

I have enough verified facts. Writing the document now.

## salon-os 顶层总览

> 适用版本：lean 实现（`api/src/lean/routes.ts`、`api/src/index.ts`、`api/db/schema.sql`、`api/wrangler.toml`）。租户：BB Studio Pte Ltd（新加坡美发连锁，12 店）。本节为系统级总览，各功能域细节见后续分章。

---

## 一、系统总览

salon-os 是一套面向新加坡美发连锁门店的多租户 SaaS，覆盖从会员储值、预约、收银下单、在线支付到提成薪资、合规报表的完整业务闭环。它由三个独立服务组成：

- **salon-api** —— 后端 API，基于 **Hono** 框架运行在 **Cloudflare Workers 运行时**（本地以 `wrangler dev --local` / Miniflare 起），数据库为唯一的 **Cloudflare D1（SQLite，52 张表）**；几乎全部业务路由集中在单文件 `api/src/lean/routes.ts`（9 个 `register*` 域函数），认证使用 PBKDF2-SHA256 口令 + HS256 JWT，并通过 host-only HttpOnly cookie `salon_os_session` 携带会话。
- **salon-web** —— 前端，基于 **Next.js 15（App Router）**，以 `next start` 提供页面；边缘 middleware 做路由级 RBAC 与身份头注入。注意：部分设置页与 `/m/clock` 等页面当前仍渲染 FIXTURES 假数据或打到 Next.js mock 路由，而非真实 API（推断为未完成对接）。
- **salon-pos-agent** —— 本地 POS 打印代理，是一个**零依赖纯 Node HTTP 服务**，为浏览器够不到的热敏小票打印与钱箱踢钮提供本地端点，通过 ESC/POS 字节驱动硬件；它独立于 Hono API 与 D1，不访问任何数据库表。

技术栈一句话：**Hono on Cloudflare Workers + D1(SQLite) + Next.js 15 + 本地 Node POS 代理**。

---

## 二、服务与端口一览

| 服务 | 进程 / 启动方式 | 端口 | 职责 | 技术栈 |
|---|---|---|---|---|
| salon-api | `wrangler dev --local`（Miniflare） | 8787 | 全部业务 API、认证、D1 读写、原子事务、cron | Hono / Cloudflare Workers 运行时 / D1(SQLite, 52 表) |
| salon-web | `next start` | 3100 | 前端页面、边缘 middleware RBAC 与身份头注入 | Next.js 15（App Router） |
| salon-pos-agent | `node`（纯 Node HTTP） | 19911（默认 `127.0.0.1`） | 小票打印 / 开钱箱，下发 ESC/POS 字节 | 零依赖 Node，独立于 API 与 D1 |

POS 代理对外暴露 4 个端点（`/status`、`/print`、`/drawer/open`、`/jobs`），支持 mock / network / system 三种驱动。

---

## 三、角色权限矩阵

JWT `lean_role` 共 7 个内部角色，外加客户门户身份 `customer`（独立 `salon_customer_session`，不进 `salon_os_session`）。能力由 `guard(c, [roles])` + `storeAllowed(scope)` + 部分 `SELF_ONLY` 三层叠加决定。下表为基于 digest 与代码已知约束的能力概览（✓=具备 / 部分=受 store 范围或 SELF_ONLY 限制、或仅部分操作 / —=不具备）。范围列说明：`area_manager/store_manager/payroll_admin/accountant` 普遍受 `storeIds` 范围约束，`staff` 多受 SELF_ONLY 约束。

| 角色 \ 能力域 | 收银/订单 | 支付 | 会员储值 | 考勤 | 提成薪资 | 报表合规 | 设置/主数据 | 范围（本店/本人） |
|---|---|---|---|---|---|---|---|---|
| owner | ✓ | ✓ | ✓ | ✓ | ✓（全局） | ✓ | ✓ | 全局（无 store 限制） |
| area_manager | ✓ | ✓ | ✓ | 部分 | 部分 | 部分 | 部分 | 本片区/本店范围 |
| store_manager | ✓ | ✓ | ✓ | 部分 | 部分 | 部分 | — | 本店范围 |
| payroll_admin | — | — | — | 部分 | 部分（受 store 范围） | 部分 | 部分 | 本店范围 |
| accountant | — | — | — | — | 部分（受 store 范围） | 部分 | 部分 | 本店范围 |
| cashier | ✓ | ✓ | 部分 | — | — | — | — | 本店范围（POS 单店登录） |
| staff | — | — | — | 部分（仅本人打卡） | 部分（SELF_ONLY 看本人） | — | — | 本人（SELF_ONLY） |
| customer（门户） | — | —（仅自付流程） | 部分（自看余额/预约/消费） | — | — | — | — | 仅本人数据 |

> 单元格中的"部分"含义随域不同（详见各功能域分章）；矩阵反映域级可达性与范围边界，不等于逐端点权限清单。

---

## 四、数据流总览

**(a) 收银下单 → 收款 → 结单（线下闭环）**

POS 收银端 → `POST /api/orders`（带 `idempotency_key` 幂等开单，行级 GST/折扣/佣金计算，`recalcOrder` 统一重算）→ `POST /api/orders/:id/payments`（储值卡预校验 + 原子扣减）→ `POST /api/orders/:id/close`（结单：触发开卡充值入账、佣金从 draft 转 approved）。退款/作废走 `/refund`、`/void`，回滚卡金与佣金。全部钱/卡多表写入由 `c.env.DB.batch([...])` 原子提交。

**(b) 在线支付 checkout → PSP → webhook → 结单**

`registerPayments` 用统一 `PaymentProvider` 适配器：`checkout` 创建 `payment_intent`（状态机 `pending → paid/failed`）→ 跳转 PSP（`mock` / `hitpay` / `stripe`，由 env 激活，未配凭据返 `501`）→ PSP 回调 webhook → `verifyWebhook` 验签 → 原子写入 posted `payments` 并**自动结单**。幂等由 intent `paid` 早返 + `WHERE status='pending'` 双重保证。

**(c) 打印小票 / 开钱箱：web → 本地代理 → 硬件**

salon-web（浏览器）→ 本地 `salon-pos-agent`（`127.0.0.1:19911`，`/print`、`/drawer/open`）→ 代理按 mock/network/system 驱动构建并下发 **ESC/POS 字节** → 热敏打印机 / 钱箱。此链路完全在本机内，不经过 Hono API，也不写 D1。

---

## 五、合规总览

- **GST（F5）** —— `registerReports` 用真实 SQL 从 `orders` 聚合出 GST-F5 报表，按 `entity.gst_registered` 门控：未注册 GST 的实体不出该报表。
- **CPF** —— payroll run 内联计算，OW（普通工资）上限 cents=740000（即 S$7,400），并做 OW / AW 拆分，结果写入 `cpf_calculations`。
- **IR8A** —— 提供 IR8A 年度薪酬合规聚合报表，聚合自 `payroll_runs` / `payroll_items`。
- **SDL** —— 按 0.25% 计提，区间 S$2 ~ S$11.25，结果写入 `sdl_calculations`。
- **外劳 Levy** —— payroll run 内计算外劳 levy；但 `levy_calculations` 表当前**只读不写**（是已知缺口）。
- **PDPA（客户数据）** —— 客户门户走独立会话 `salon_customer_session`，仅可读本人余额/预约/消费；客户数据访问受身份隔离（推断为 PDPA 个人数据最小可见性约束）。
- **审计 audit_logs** —— 钱/卡及敏感写入路径记审计，报表域提供 `audit_logs` 查询端点（注意：schema 仅有 `audit_logs`，无 `audit_log` 单数表）。

---

## 六、安全与权限边界

- **身份与口令** —— 口令用 **PBKDF2-SHA256 / 100k 迭代** 哈希校验；会话签发 **HS256 JWT**，员工层经 host-only HttpOnly cookie `salon_os_session` 携带 `lean_role` / `storeIds` / `entityIds` / `sessionVersion`；首登强制改密（`PASSWORD_CHANGE_REQUIRED`）；客户层走独立 `salon_customer_session`。
- **登录防护** —— 失败计数在 D1 锁定（`LOGIN_FAILURE_LIMIT` 次 / `LOGIN_LOCK_SECONDS`）+ CACHE 限流（`LOGIN_RATE_LIMIT_*`）双层；口令最短长度与弱口令黑名单校验。
- **授权三层** —— `guard(c, [roles])`（角色门）+ `storeAllowed(scope)`（store/entity 范围门）+ `SELF_ONLY`（仅本人）叠加；commission / payroll-run 列表与 staff 详情已补 store scope 与 SELF_ONLY 防 IDOR。
- **钱/卡原子性** —— 所有涉及金额、储值卡、佣金的多表写入统一走 `c.env.DB.batch([...])` 原子事务，配 `PRAGMA foreign_keys=ON` 强制 FK。
- **储值卡归属 + 幂等** —— 卡扣减前做归属与余额预校验；订单幂等靠 `orders.idempotency_key` 部分唯一索引，支付幂等靠 `payment_intents UNIQUE(provider, external_ref)` 及 intent 状态机。
- **POS 代理最小权限** —— `salon-pos-agent` 默认仅绑定 `127.0.0.1`（普通用户进程，不碰数据库），通过 CORS 与 token 约束调用方，权限面收敛到本机打印/钱箱。
- **CSP 与边缘 RBAC** —— salon-web 边缘 middleware 做路由级 RBAC 与身份头注入，配安全响应头（含 CSP）；`wrangler.toml` 绑定 D1 / KV×2 / R2×3 并配每日 cron。

---

> 端点/表计数口径说明：`routes.ts` 含 85 条字面 `app.<method>(` 调用，其中两处为 for-loop 模板（展开为 3 个 payroll-status + 10 个 export = 13 个真实 handler），故约 96 个可达 handler；`index.ts` 另加 `GET /`、`GET /health`、`/api/admin/mrrj-sync/*`（5 个）及导出的 `scheduled()` cron；POS-agent 为独立服务（4 个端点）。schema 实有 **52 张表**（`audit_log` 单数、`sqlite_master`、`DB` binding 均非业务表，不计入）。

---

# 功能域详解

## 1. 认证与多层登录

> 代码主体在 `api/src/lean/routes.ts` 的 `registerAuth`(L542-955);口令哈希 `api/src/auth/pbkdf2.ts`,JWT `api/src/auth/jwt.ts`;表结构 `api/db/migrations/0008_lean_os_schema.sql`。文中标注 file:line 处均为该仓库真实代码。

### 功能清单

逐个端点(做什么 — 路径/方法):

- 员工/集团/POS 登录 — `POST /api/auth/login` 与别名 `POST /auth/login`(同一 `handleLogin`,L543-687)。校验 `login_name`+`password`,成功签发 12h JWT 并下发 `salon_os_session` cookie。
- 当前会话信息 — `GET /api/auth/me` 与别名 `GET /auth/me`(同一 `handleMe`,L870-888)。返回 `session{userId,role(web 别名),name,login_name,storeId,storeIds,entityIds}`。
- 修改/认领密码 — `POST /api/auth/change-password` 与别名 `POST /auth/password/change`(同一 `handleChangePassword`,L890-946)。校验旧密码+新密码策略,改密后 `session_version+1` 并重新签发 cookie。
- 登出 — `POST /api/auth/logout` 与别名 `POST /auth/logout`(同一 `handleLogout`,L948-954)。仅清 `salon_os_session` cookie(`clearSessionCookie`,L157-160)。
- 客户门户登录(首登认领密码)— `POST /api/customer/login`(L715-738)。手机号 `phone`+`password`;若客户 `password_hash` 为空则首登把本次密码当作认领密码写入(需 ≥6 位),否则校验;签发 30 天 `customer` JWT,下发 `salon_customer_session` cookie。
- 客户门户自查 — `GET /api/customer/me`(L740-754)。读 `salon_customer_session`,返回客户基本信息 + 储值卡余额合计 + 最近 10 条预约/订单。
- 客户门户登出 — `POST /api/customer/logout`(L756-760)。清 `salon_customer_session` cookie(Max-Age=0)。

底层鉴权机制(被上述及全 API 复用):
- `resolveUser`(L318-353):从 `Authorization: Bearer` 或 `salon_os_session` cookie 取 token → `verifyJwt` → 回查 `users` 表校验 `status='active'` 且 `payload.sessionVersion === row.session_version`,据此重建 `SessionUser`。
- `guard(c, roles)`(L367-379):未登录 401 `UNAUTHORIZED`,角色不符 403 `ROLE_FORBIDDEN`,首登未改密 403 `PASSWORD_CHANGE_REQUIRED`。
- `normalizeRole`(L68-71):把 web 别名/旧名映射到 lean 角色(`ROLE_ALIASES`:`boss→owner`,`finance→accountant`,`manager→store_manager`,L31-35)。
- `toWebRole`(L134-150):反向把 lean 角色折叠成 web 角色(`owner→boss`;`accountant/payroll_admin→finance`;`area_manager/store_manager→manager`;`cashier/staff→staff`)。

**四层登录的实际区分**(均走同一 `handleLogin`,差异在该 `users` 行被分配的角色与门店范围):
- 集团层:`user_roles` 含 `owner`(`scope_type='group'`)→ JWT `lean_role=owner`,`isGlobalStoreUser` 为真,跨店全通。
- POS 单店层:`cashier` 角色,绑定单店 `user_store_access` → `storeIds` 单元素,`storeAllowed` 仅该店。
- 员工层:`staff` 角色,门店受限且多处 `SELF_ONLY`(见权限节)。
- 客户层:不走 `users`,走 `customers`+独立 `/api/customer/*` 端点与独立 cookie。

### 权限

- `POST /api/auth/login`、`/auth/login`:**无 guard**(登录入口)。防护靠:`users.login_name` 查不到/`status!='active'`/口令错 → 401 `INVALID_LOGIN`;`locked_until` 未到期 → 429 `ACCOUNT_LOCKED`;`CACHE` 失败计数 ≥ `LOGIN_RATE_LIMIT_MAX(10)` → 429 `TOO_MANY_ATTEMPTS`(`Retry-After` 头)。无 storeAllowed/SELF_ONLY。
- `GET /api/auth/me`、`/auth/me`:`guard(c, ALL_ROLES)`(L871),`ALL_ROLES` = owner/area_manager/store_manager/cashier/staff/payroll_admin/accountant(L21-29)。无 store/SELF 限制,只返回自身会话。
- `POST /api/auth/change-password`、`/auth/password/change`:`guard(c, ALL_ROLES)`(L891)。注意此端点路径被 `guard` 的 PASSWORD_CHANGE_REQUIRED 白名单放行(L374:`/auth/change-password`、`/auth/logout`、`/auth/me` 三条豁免),使首登未改密用户唯一能调的就是改密/登出/me。改密只作用于自身 `users.id`(`user.id` 取自 token),无 store 限制。
- `POST /api/auth/logout`、`/auth/logout`:**无 guard**,仅吐清除 cookie 的 set-cookie(纯客户端登出,服务端不撤 token;实际失效靠改密时 `session_version` bump)。
- 客户门户(独立鉴权,不经 `guard`/`resolveUser`):
  - `POST /api/customer/login`:无 guard;校验失败返回 401 `NO_SUCH_CUSTOMER`/`BAD_CREDENTIALS`,首登密码 <6 位 → 400 `PASSWORD_TOO_SHORT`。
  - `GET /api/customer/me`:手动解析 `salon_customer_session` cookie + `verifyJwt`,且强制 `payload.role==='customer'`(L746),否则 401 `BAD_SESSION`;数据严格按 `payload.sub` 客户 id 过滤(`member_cards`/`appointments`/`orders` 均 `WHERE customer_id = ?`),即客户层天然 SELF_ONLY。
  - `POST /api/customer/logout`:无 guard,仅清 cookie。
  - 客户 JWT 不含 storeIds/entityIds(均 `[]`),`storeId=null`,`sessionVersion=0`,故客户 token 无法通过 `guard`(角色不在 `ALL_ROLES`)进入员工侧任何端点。

> IDOR 修复(SELF_ONLY)落在员工域而非本认证域:`GET /api/staff/:id`(L2164-2171)对 `role==='staff'` 的用户用 `users.staff_id` 反查,`ownStaffId !== id` 时 403 `SELF_ONLY`,确保员工只能看自己档案。本认证域内的等效约束是客户 `/me` 按 `sub` 过滤。

### 链路

- 员工/POS 登录:`web 登录页 / POS(cashier 落 /cashier)` → `POST /api/auth/login` → 读 `users`(按 `login_name`)→ 读 `user_roles`(取最高优先级角色,SQL `ORDER BY CASE role ...` L604-613)→ 读 `user_store_access`(组 `storeIds`)→ `signJwt`(HS256)→ 写 `users`(清零 `failed_login_count`/`locked_until`、写 `last_login_at`)→ `clearLoginFailures`(删 `CACHE` 限流键)→ 写 `audit_logs`(`auth.login_success`)→ 下发 `salon_os_session` cookie。**不调 PSP/打印机**。
- 登录失败:`POST /api/auth/login` → 读 `users` → `verifyPassword` 失败 → 写 `users`(`failed_login_count+1`,达 `LOGIN_FAILURE_LIMIT(10)` 则置 `locked_until=now+5min`)→ `bumpLoginFailures`(写 `CACHE`,TTL 5min)→ 视情况 429。`CACHE` 异常时回退到 D1 `users` 锁定为权威(L289 注释)。
- 取会话:`web 任意已登录页 / 移动端` → `GET /api/auth/me` → `resolveUser` 回查 `users`(校验 `status`+`session_version`)→ 仅返回 token 内信息,无额外写。
- 改密:`web 改密/首登认领页` → `POST /api/auth/change-password` → 读 `users`(取 `password_hash`/`session_version`)→ 校验旧密、策略、禁复用 → 写 `users`(新 `password_hash`、`password_changed_at`、`session_version+1`、清锁)→ 重签 JWT 下发 cookie → 写 `audit_logs`(`auth.password_changed`)。`session_version+1` 使所有旧 token 在 `resolveUser` L341 比对失败而即时失效。
- 客户登录:`客户门户 H5` → `POST /api/customer/login` → 读 `customers`(按 `phone_e164`,`LIMIT 1`)→ 首登则写 `customers.password_hash`/否则 `verifyPassword` → `signJwt`(30 天)→ 下发 `salon_customer_session`。**不调外部**。
- 客户自查:`客户门户 H5` → `GET /api/customer/me` → 读 `customers` + `member_cards`(余额合计) + `appointments` + `orders`(各 `WHERE customer_id=?`),只读不写。

### 储存

写主体表 `users`(L280-296),关键字段(读/写):
- 读:`id, login_name, display_name, password_hash, status, password_changed_at, session_version, failed_login_count, locked_until, staff_id`。
- 写(登录成功):`failed_login_count=0, locked_until=NULL, last_login_at, updated_at`(L645-649)。
- 写(登录失败):`failed_login_count, locked_until, updated_at`(L587-591)。
- 写(改密):`password_hash, password_changed_at, session_version, failed_login_count=0, locked_until=NULL, updated_at`(L912-919)。
- 唯一键/幂等:`login_name TEXT NOT NULL UNIQUE COLLATE NOCASE`(大小写不敏感唯一);`status CHECK IN ('active','locked','disabled')`;`failed_login_count CHECK >= 0`。

读:`user_roles`(L299-313)— `role, scope_type, scope_id, expires_at`;按 `expires_at IS NULL OR > now` 过滤未过期角色,`UNIQUE (user_id, role, scope_type, scope_id)`。`entityIds` = 该用户 `scope_type='entity'` 的 `scope_id` 集合(L625-627)。
读:`user_store_access`(L315-330)— `store_id`;`UNIQUE (user_id, store_id)` → `storeIds`。
写:`audit_logs`(L332-352,`audit()` 在 L387-422)— `actor_user_id, actor_role, actor_ip, action, subject_type, subject_id, entity_id, store_id, old_json, new_json, reason, request_id`;本域写两类 `action`:`auth.login_success`、`auth.password_changed`。`id` 为 `AUTOINCREMENT`。

客户层 `customers`(L357-376):读 `id, display_name, phone_e164, password_hash`;首登/认领时写 `password_hash, updated_at`(L726)。
- 观察(非编造):基础 schema `customers.phone_e164` **仅有索引 `idx_customers_phone`、无 UNIQUE 约束**,且登录查询用 `LIMIT 1`(L720),手机号重复时取任意一行 —(推断)存在多客户共号时认领到错账户的风险。
- 观察:基础迁移 `0008` 的 `customers` 未见 `password_hash` 列定义,但代码读写该列;(推断)该列由后续未在 `db/migrations` 命中的迁移或运行期 schema 补充,需以实际库为准。
- 客户自查只读 `member_cards.balance_cents`(`SUM ... WHERE customer_id`)、`appointments(id,start_at,status)`、`orders(id,order_no,business_date,total_cents)`。

事务边界:本认证域的写均为**单条 `prepare().run()`**,未使用 `DB.batch`(钱/卡才走 batch 原子事务,不在本域)。`CACHE` 限流键 `lean:auth:login:<login>:<ip>`(`loginRateKey` L268-272)为 best-effort、非事务,且与 `users.locked_until` 是**双层**(CACHE 速率限流 + D1 账户锁定)。

口令与令牌实现:
- 口令 `PBKDF2-SHA256, 100_000 iterations, salt 16B, hash 32B`,存储格式 `"<saltHex>:<hashHex>"`,`verifyPassword` 走 `constantTimeEqual`(`pbkdf2.ts` L1-58)。
- JWT `HS256`,SubtleCrypto HMAC-SHA256,payload 含 `sub,role(web 别名),lean_role,name,login_name,storeId,storeIds,entityIds,sessionVersion,iat,exp`;`verifyJwt` 校验签名 + `exp`(`jwt.ts`)。员工 token `exp=iat+12h`,客户 token `exp=iat+30 天`。
- cookie `salon_os_session`:`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=43200`,仅当 `AUTH_COOKIE_DOMAIN` 配置时加 `Domain`(否则 host-only)(`sessionCookie` L152-155)。`salon_customer_session` 同属性、`Max-Age=2592000`(L736)。
- 口令策略 `passwordPolicyError`(L121-132):最短 `MIN_PASSWORD_LENGTH=10`、禁弱口令集 `FORBIDDEN_PASSWORDS`、不得含 login_name、≥3 类字符;改密禁复用旧哈希(L908)。注意客户首登认领仅要求 ≥6 位,**不走** `passwordPolicyError` —(推断)客户口令强度弱于员工。
- `JWT_SECRET` 缺失:登录/改密/客户登录返回 500 `JWT_SECRET_MISSING`,`resolveUser` 直接返回 null(视为未登录)。

`purpose:'password-change'` 短时令牌:`JwtPayload` 类型保留该字段(`jwt.ts` L40),但当前 `handleLogin` 未签发该类型 token,首登强制改密改由 `guard` 依据 `passwordChangedAt` 为空 + 路径白名单实现(L372-377)—(推断)`purpose` 为设计预留/历史路径,现行实现未使用。

### 合规

- PDPA(客户数据):客户口令以 PBKDF2 哈希存储,`/api/customer/me` 严格按 `sub` 仅返回本人数据,符合最小授权;但客户首登认领密码门槛低(≥6 位、无复杂度校验)且 `phone_e164` 无唯一约束,(推断)存在账户认领越权与弱口令的 PDPA 暴露面,需关注。
- 审计:登录成功与改密均落 `audit_logs`(含 `actor_ip`/`request_id`),为安全审计与异常登录追溯提供链路。**注意**:登录失败、登出、客户三端点**均未写 `audit_logs`**,失败侧仅靠 `users.failed_login_count`/`CACHE` 计数 —(推断)失败登录无审计留痕,审计完整性有缺口。
- GST/CPF/IR8A/SDL:本认证域不直接计算或申报税费/公积金(这些在 `/api/reports/{gst,cpf,ir8a}` 等报表域),认证域仅通过角色/门店/实体范围(`lean_role`、`storeIds`、`entityIds`)为这些合规报表端点提供 RBAC 准入。本域对 GST/CPF/IR8A/SDL **无直接合规面**,仅为间接的访问控制前置。

---

## 2. 工作台与统计

本域由 `registerDashboard(app)` 注册(routes.ts L957-1084,注册点 L3187),共 3 个 **只读** 聚合端点。全部走 `first()` / `all()` 查询,**无 `DB.batch`、无 `audit()` 写入**(已 grep 确认)。

> 关键背景:三个端点都用 SQLite 的 `date('now', '+8 hours')`(SGT)或客户端传入的 `date` 作为时间锚。由于库内数据为历史(最新约 2026-04),在当前实际时钟下 `orders_today` / `ordersThisMonth` / `revenue_today` / `revenue_this_month` 等"今日/本月"字段会聚合到空区间,**返回 0 属预期,非 bug**。

### 功能清单

逐个端点(路径 / 方法 / 一句话功能):

| 端点 | 方法 | 功能 | 行号 |
|---|---|---|---|
| `/api/stats` | GET | 按 store scope 聚合 6 个 KPI:活跃会员总数、近 30 天活跃会员、今日订单数、本月订单数、今日营收(cents)、本月营收(cents) | L958-1016 |
| `/api/tenant/summary` | GET | 返回租户主体信息:`tenantId`、`tenantName`、门店数 `storeCount`、门店列表 `stores[{id,name}]` | L1018-1035 |
| `/api/dashboard` | GET | 按指定/默认 `date` 给单日工作台:当日销售额、已付额、预约数、未付订单数、缺打卡告警数 | L1037-1083 |

`/api/stats` 返回字段(L1008-1015):`members_total`、`members_active_30d`、`orders_today`、`orders_this_month`、`revenue_today_cents`(字符串)、`revenue_this_month_cents`(字符串)。营收两字段用 `String(...)` 序列化(推断:避免大整数 JS 精度问题)。

`/api/dashboard` 返回字段(L1072-1082):`ok`、`date`、`store_id`、`store_ids`、`appointments_today`、`sales_today_cents`、`paid_today_cents`、`unpaid_orders_count`、`missing_clock_out_alerts`。

### 权限

- **`/api/stats`**:`guard(c, ["owner","area_manager","store_manager","payroll_admin","accountant"])`(L959)。**不含 cashier/staff**——一线收银和员工看不到该统计。store scope 经 `scopeForStore(user, requestedStoreId)`(取 `storeId` query,L961)。
- **`/api/tenant/summary`**:`guard(c, ALL_ROLES)`(L1019),即 owner/area_manager/store_manager/cashier/staff/payroll_admin/accountant 全员可调。**不做 store scope 过滤**——直接查全租户 entities/stores 列表(L1021-1028)。
- **`/api/dashboard`**:`guard(c, ALL_ROLES)`(L1038),全员角色可调,但 store scope 经 `scopeForStore(user, requestedStoreId(c))`(L1041)收敛到本人门店。

**store scope 机制(三端点共用)**:
- `scopeForStore`(L96-113):owner 属 `GLOBAL_STORE_ROLES`(L37),不传 storeId 时 `{all:true}` 看全租户;传了则限定该单店。非 owner 传了不属于自己的 storeId → 返回 403 `SCOPE_MISMATCH`(L103);完全无 storeIds → 403 `STORE_SCOPE_REQUIRED`(L109)。
- `/api/stats` 用 `storeScopeSql(scope, "store_id")`(orders 表,L964)与 `storeScopeSql(scope, "home_store_id")`(customers 表,L965)分别拼 SQL。`storeScopeSql`(L115-119):`all` 时返回空串(不过滤);ids 为空时返回 ` AND 1 = 0`(查不到任何行,fail-safe)。
- `/api/dashboard` 自建 `storeClause`(L1043-1045):`all` → `1 = 1`,否则 `store_id IN (?,...)`。
- **无 `SELF_ONLY` 限制**:本域三端点均无 staff-本人级过滤,统计粒度只到门店,不到个人。
- **客户门户(customer)**:`customer` 角色不在任一 guard 列表内,**完全无法访问本域三端点**,客户门户无工作台/统计入口。

### 链路

数据流(谁调用 → 端点 → 读表 → 外部依赖):

- `/api/stats`:**web 管理端工作台/概览页(推断)→ GET /api/stats → 读 customers(WHERE status='active' / updated_at)+ orders(business_date, status, total_cents)→ 不调任何外部(无 PSP / 无打印机)**。具体:membersTotal(customers,L966)、membersActive30d(customers,L971)、ordersToday(orders,L978)、ordersThisMonth(orders,L985)、revenueToday(orders SUM total_cents,L993)、revenueThisMonth(orders,L1000)。
- `/api/tenant/summary`:**web 端 / 登录后初始化(推断,用于拿租户名+门店下拉)→ GET /api/tenant/summary → 读 entities(active,LIMIT 1)+ stores(active)→ 无外部**。
- `/api/dashboard`:**web 管理端单日工作台(推断)→ GET /api/dashboard?date&store_id → 读 orders + appointments + orders(unpaid)+ attendance_days → 无外部**。具体:sales(orders SUM total_cents/paid_cents,L1046)、appointments(appointments COUNT by start_at 区间,L1053)、unpaid(orders WHERE balance_due_cents>0,L1060)、missingClock(attendance_days WHERE status='incomplete',L1066)。

三端点均为纯读聚合,**不触达 PSP/支付、不触达 POS 打印代理(19911)**。调用方为前端读取层(推断:收银/移动端一般不调统计 API,因 stats 不含 cashier/staff;dashboard 全员可调,可能移动端也用)。

### 储存

涉及表与读写(本域 **全部为读**,无写入,无事务边界):

| 表 | 读取字段/条件 | 用途 |
|---|---|---|
| `customers` | `status`、`updated_at`、`home_store_id` | 会员总数 / 30 天活跃(L966-977) |
| `orders` | `business_date`、`status`('closed'/'unpaid'/'voided')、`total_cents`、`paid_cents`、`balance_due_cents`、`store_id` | 订单数、今日/本月营收、未付订单(L978-1007, L1046-1065) |
| `entities` | `id`、`legal_name`、`trading_name`、`status`、`created_at` | 租户主体(L1021-1024) |
| `stores` | `id`、`display_name`、`status` | 门店列表/计数(L1025-1028) |
| `appointments` | `store_id`、`start_at` | 当日预约计数(L1053-1059) |
| `attendance_days` | `store_id`、`work_date`、`status`('incomplete') | 缺打卡告警(L1066-1071) |

- **事务边界**:无。三端点不写库,故无 `DB.batch`、无唯一键/幂等需求。
- **状态语义**:营收只统计 `status='closed'`(L997/L1005);订单数统计 `'closed','unpaid'`(L982/L990);dashboard 销售排除 `'voided'`(L1049)。
- **时区**:订单/营收用 `date('now', '+8 hours')` 折算 SGT(L981 等);dashboard 的 appointments 用 UTC 字符串区间 `${date}T00:00:00.000Z` ~ `T23:59:59.999Z`(L1057-1058)——**与 orders 的 SGT business_date 锚点不一致(推断:appointments 按 UTC 日界、orders 按 SGT 业务日,跨午夜可能有边界差)**。

### 合规

- **PDPA(客户数据)**:`/api/stats` 读 `customers` 表,但仅做 `COUNT(*)` 聚合,**不返回任何客户 PII**(无姓名/手机/email),仅返回总数;PDPA 暴露面低。
- **GST**:营收字段为 `total_cents` 的原值 SUM,**不在本域做 GST 拆分/计税**(推断:GST 处理在订单/财务域,工作台只展示含税总额)。
- **CPF / IR8A / SDL**:本域不涉及薪酬/公积金计算;`attendance_days` 仅取 `status='incomplete'` 计数做缺打卡告警,**不产出薪酬数据**。
- **审计**:本域 **无 `audit()` 调用**——纯读端点不写审计日志(符合预期,读操作通常不审计)。
- 综合:**本域基本无直接合规面**,唯一需注意的是 `/api/stats` 触及 customers 表(PDPA 范畴),但因仅聚合计数而风险可忽略。

---

## 3. 预约

预约域代码集中在 `registerAppointments`(`api/src/lean/routes.ts` L1086-1248),共 6 个端点。预约本身只触及 `appointments` 与 `appointment_services` 两表;`appointment_resources` 表在 schema 中存在(`api/db/schema.sql` L552-561)但**本域代码内未出现任何读写**(推断由排程/资源占用流程在别处使用,本域不涉及)。所谓"完成预约转订单"不在本域内实现:预约状态置 `completed` 并写 `completed_order_id` 的逻辑发生在**订单域**(下文链路说明)。

### 功能清单

- **列出预约** — `GET /api/appointments`:按门店 scope 返回最多 500 条预约,LEFT JOIN `customers` 带出 `customer_name`,按 `start_at ASC` 排序(L1087-1103)。
- **可用性检查** — `GET /api/appointments/availability`:对单个 `staff_id` + `start_at` + `duration_minutes`(默认 60)算出 `end_at`,检测时间冲突的已排预约和 `staff_time_blocks`,返回 `available` 布尔 + `conflicts` + `blocks` + `end_at`(L1105-1138)。query 参数:`store_id`、`staff_id`、`start_at`、`duration_minutes`。
- **创建预约** — `POST /api/appointments`:写一条 `appointments` + 逐条写 `appointment_services`;`end_at` 由各 service 的 `duration_minutes` 之和算出;初始 `status` 为 `confirmed`(若 body 传 `status==='confirmed'`)否则 `booked`(L1140-1186),返回 201。
- **预约详情** — `GET /api/appointments/:id`:返回单条预约 + 其 `appointment_services`(按 `sort_order`)+ 最近 50 条该预约的 `audit_logs`(L1188-1202)。
- **改预约时间/备注** — `PATCH /api/appointments/:id`:只允许改 `start_at`、`end_at`、`notes` 三个字段(L1204-1220)。
- **改预约状态** — `PATCH /api/appointments/:id/status`:状态机流转,合法值 `booked/confirmed/checked_in/completed/cancelled/no_show`;按状态自动盖时间戳;`cancelled` 必须带 `reason`(L1222-1247)。

### 权限

所有端点先过 `guard(c, [roles])`(JWT `lean_role`),再做门店级 scope 校验。无任何 `SELF_ONLY` 限制,无 `customer`(客户门户)端点。

- `GET /api/appointments` — guard 角色:`owner / area_manager / store_manager / cashier / staff`(L1088)。门店过滤靠 `scopeForStore(user, requestedStoreId(c))` + `storeScopeSql(scope, "a.store_id")`,把 scope 拼进 WHERE,非全局用户只看自己门店(L1090-1092)。
- `GET /api/appointments/availability` — guard 角色:`owner / area_manager / store_manager / cashier`(**不含 staff**,L1106)。用 `storeAllowed(user, storeId)` 判门店,不通过返回 403 `SCOPE_MISMATCH`;缺 store/staff/start 返回 422 `STORE_STAFF_START_REQUIRED`(L1112-1113)。
- `POST /api/appointments` — guard 角色:`owner / area_manager / store_manager / cashier`(不含 staff,L1141)。`storeAllowed` 判门店(L1148);缺 store/start/services 返回 422 `STORE_START_SERVICES_REQUIRED`(L1147)。
- `GET /api/appointments/:id` — guard 角色:`owner / area_manager / store_manager / cashier / staff`(L1189)。先查出预约再用 `storeAllowed(user, appointment.store_id)` 判门店(L1194),不存在返回 404。
- `PATCH /api/appointments/:id` — guard 角色:`owner / area_manager / store_manager / cashier`(不含 staff,L1205)。先查存在再 `storeAllowed`(L1210)。
- `PATCH /api/appointments/:id/status` — guard 角色:`owner / area_manager / store_manager / cashier`(不含 staff,L1223)。先校验 `status` 合法(否则 422 `INVALID_STATUS`),再查存在 + `storeAllowed`,`cancelled` 缺 reason 返回 422 `REASON_REQUIRED`(L1228-1235)。

**客户门户:** 本域无 `customer` 角色端点。客户的预约数据只作为别域的只读子资源出现——客户域 `GET` 客户卡片(L751,角色守护非 customer)和客户详情(L2018)里 `SELECT ... FROM appointments WHERE customer_id = ?` 带出最近预约列表。客户**不能**通过本域端点自助创建/改预约。

### 链路

- **列表/详情**(web 排程页 / 收银台):`web 预约页 → GET /api/appointments(或 /:id) → 读 appointments + LEFT JOIN customers(+ /:id 读 appointment_services + audit_logs) → 仅 DB`。不调外部。
- **可用性**(排约前的 staff 档期校验):`web/收银 → GET /api/appointments/availability → 读 appointment_services JOIN appointments(排除 cancelled/no_show/completed 的时间重叠) + 读 staff_time_blocks(请假/休息/培训等占用) → 返回 available 布尔 → 仅 DB`。时间重叠判据 `? < a.end_at AND ? > a.start_at`(半开区间,L1122/L1131)。
- **创建**(电话/walk-in 收银建约):`收银/web → POST /api/appointments → 写 appointments(insertRow) → 循环写 appointment_services(每条 insertRow) → 写 audit_logs(action=appointment.create) → 仅 DB`。注意:逐条 insert,**未用 DB.batch 包成单事务**(见储存)。
- **改时间/状态**:`收银/web → PATCH /api/appointments/:id 或 /:id/status → patchRow(appointments) → 写 audit_logs(appointment.update / appointment.cancel) → 仅 DB`。
- **完成转订单(跨域,非本域)**:订单 close 时回写预约。`收银 → POST /api/orders/:id/close → recalcOrder → patchRow(orders, status/closed_at) → 若 order.appointment_id 存在则 patchRow(appointments, {status:'completed', completed_order_id: id}) → ...`(`routes.ts` L1442-1443,registerOrders 域);另在订单完成支付路径 L1911 也有同样的 `status='completed', completed_order_id` 回写。**因此 `completed_order_id` 字段由订单域写,预约域只读不写。**

全域**不调任何外部系统**(无 PSP/Stripe、无打印代理 19911 调用)。

### 储存

涉及的表与关键字段:

- **`appointments`**(主表,读写) — schema `api/db/schema.sql` L508-529。写入字段:`id`(`newId("appt")`)、`store_id`、`customer_id`、`walk_in_name`、`walk_in_phone`、`start_at`、`end_at`(后端按 service 时长合计算出,非客户端传)、`status`(CHECK: booked/confirmed/checked_in/completed/cancelled/no_show)、`source`(默认 phone;CHECK: phone/whatsapp/walk_in/online/import)、`notes`、`created_by`、`confirmed_at`、`created_at`、`updated_at`。状态流转额外写 `checked_in_at`、`cancelled_at`、`cancelled_by`、`cancel_reason`。`completed_order_id` 字段定义在此表(L523)但由订单域写入。索引:`(store_id,start_at,end_at)`、`(customer_id,start_at DESC)`、`(status,start_at)`。
- **`appointment_services`**(明细,读写) — schema L534-550。写入字段:`id`(`newId("apptsrv")`)、`appointment_id`、`service_id`、`service_name_snapshot`(服务名快照,默认 "Service")、`staff_id`、`duration_minutes`、`price_cents`(默认 0)、`sort_order`、`status`(默认 booked)。CHECK 约束:`duration_minutes > 0`、`price_cents >= 0`。索引:`(appointment_id)`、`(staff_id)`。
- **`appointment_resources`**(只读引用,本域不操作) — schema L552-561,字段 `id/appointment_id/resource_id/start_at/end_at`,索引 `(resource_id,start_at,end_at)`。本域 6 个端点均未读写该表(推断:资源占用由排程/资源域处理)。
- **`staff_time_blocks`**(只读) — schema L202-215,可用性检查读取以排除 staff 请假/休息/培训等占用;`block_type` CHECK: leave/break/training/manual_block/medical/other。
- **`customers`**(只读 JOIN) — 列表里 LEFT JOIN 带出 `display_name AS customer_name`。
- **`audit_logs`**(写 + 读) — 创建/更新/取消写审计;详情端点读最近 50 条。

**事务边界 / 幂等:**
- 本域**未使用 `c.env.DB.batch([...])` 原子事务**。`POST /api/appointments` 是先 `insertRow(appointments)` 再循环 `insertRow(appointment_services)`(L1152-1183),多条独立写入——若中途失败可能留下无 service 的预约(推断的潜在一致性风险)。这与任务背景里"钱/卡写入用 DB.batch 原子事务"的约定一致:**预约不涉及钱/卡,故未走 batch**。
- 无显式幂等键:`id` 由 `newId()` 生成,重复 POST 会创建重复预约;唯一性仅靠各表 `id` 主键,`appointments` 表本身无业务唯一约束(无 store+staff+time 的 UNIQUE),时间冲突仅靠 availability 端点**事前软校验**,不在 DB 层强制。

### 合规

- **PDPA(客户数据):** 预约直接存储客户 PII——`appointments.walk_in_name`、`walk_in_phone`,以及通过 `customer_id` 关联 `customers`。这些是 PDPA 管辖的个人数据;门店 scope(`storeAllowed`/`storeScopeSql`)限制跨店访问,所有写操作进 `audit_logs`(create/update/cancel),构成 PDPA 所需的访问/变更可追溯。`cancel_reason` 等自由文本字段也可能含个人数据。
- **审计:** 创建、更新、取消均写 `audit_logs`(`subject_type='appointment'`),含 `old/new JSON` 快照与 `reason`,满足操作可追溯。
- **GST / CPF / IR8A / SDL:** 预约域本身**无直接合规面**——不产生金额、税、佣金或工资。`appointment_services.price_cents` 仅为预估快照,真实计税/GST 发生在订单与支付域(预约 close 转订单后)。CPF/IR8A/SDL 属薪酬域,与预约无直接关系。

---

## 4. 收银与订单

> 本章只覆盖 `registerOrders`（L1250-1521）及其直接依赖的纯逻辑：`recalcOrder`（L444）、`createCommissionForItem`（L488）、`creditCardsForClosedOrder`（L1745）、`createCardTxn`（L1919）。在线收款 `/checkout`、`/intents`、`/api/webhooks/:provider`（`registerPayments` L1787-1917）属于**支付域**，此处仅在链路里点到为止、不重复展开 PSP 细节。

### 功能清单

逐个端点（方法 + 路径 + 一句话），全部定义在 `routes.ts` 的 `registerOrders`：

- **GET `/api/orders`**（L1251）— 订单列表，支持 `from`/`to`/`sn`(=`q`) 过滤、`page`/`limit` 分页；SQL 内用大量字段别名给单据页用（见「储存」）。
- **POST `/api/orders`**（L1273）— 开单：写 `orders` + 逐行写 `order_items`（含行级 GST/折扣计算），每个合格行同时生成佣金草稿；支持 `idempotency_key` 幂等。
- **GET `/api/orders/:id`**（L1352）— 单据详情：按 `id` 或 `order_no` 取单，连带返回 items / payments / card_transactions / commission_entries / 最近 50 条 audit。
- **PATCH `/api/orders/:id`**（L1371）— 改单（仅 `status='open'` 时）：可改 `customer_id`、`order_discount_cents`，改后 `recalcOrder` 重算。
- **POST `/api/orders/:id/payments`**（L1389）— 录一笔线下/储值卡付款：储值卡付款先预校验归属+余额，再原子扣卡 + 写 `card_transactions`，最后 recalc。
- **POST `/api/orders/:id/close`**（L1434）— 结单：先 recalc，按余额置 `closed`/`unpaid`，关联预约置完成，佣金转 `approved`，并触发开卡/充值入账。
- **POST `/api/orders/:id/refund`**（L1454）— 部分/全额退款：校验可退额度，写 `refunds`，佣金作废，储值卡付款则回充卡金；全退则单据置 `refunded`。
- **POST `/api/orders/:id/void`**（L1497）— 作废整单：`orders`/`payments`/`commission_entries` 三表批量置 `voided`，储值卡付款全额回充。

辅助纯逻辑（非端点，但是本域核心）：

- **`recalcOrder(c, orderId)`**（L444）— 订单金额唯一真相：聚合非 voided 行的 `gross/discount/net/gst`，**减去 refunds（status='refunded'）**，按 `order_discount_cents` 算 `discRatio = total/taxableRaw` **等比缩放 taxable 与 gst**，算 `paid = posted付款 − 已退`，`balance = max(0, total−paid)`，回写 `orders` 七个汇总字段。
- **`createCommissionForItem`**（L488）— 按 staff/store/group 优先级选 `commission_rules`，`fixed` 取固定额、否则按 `net_cents × rate_bps` 算佣金，写 `commission_entries`（status='draft'）。
- **`creditCardsForClosedOrder`**（L1745）— 结单/webhook 自动结单共用：扫 `item_type IN ('card_topup','card_sale')` 的活动行，找/建 `member_cards`（仅 `card_sale` 才新建卡），调 `createCardTxn` 以 `topup` 入账。
- **`createCardTxn`**（L1919）— 储值卡变动唯一入口：原子 `UPDATE member_cards`（带 `balance_cents + ? >= 0` 防透支 + `customer_id` 归属校验），靠 `meta.changes !== 1` 抛 `CARD_BALANCE_NEGATIVE_OR_OWNERSHIP`，再写 `card_transactions` 带 `balance_after_cents`。

### 权限

`guard(c, [roles])` 先校验登录态再校验角色（L367），未改初始密码会被拦在 `PASSWORD_CHANGE_REQUIRED`。`storeAllowed`（L381）：global 用户（owner/area_manager 类）放行所有店，否则要求 `storeId ∈ user.storeIds`。

| 端点 | guard 角色 | 门店/范围限制 |
|---|---|---|
| GET `/api/orders` | owner, area_manager, store_manager, cashier, accountant | `scopeForStore` + `storeScopeSql("o.store_id")` 把列表限定到本人门店范围 |
| POST `/api/orders` | owner, area_manager, store_manager, cashier | `storeAllowed(user, storeId)`，否则 403 `SCOPE_MISMATCH` |
| GET `/api/orders/:id` | owner, area_manager, store_manager, cashier, accountant, **staff** | 取单后校验 `storeAllowed(order.store_id)`（staff 是本域唯一能读单的非收银角色） |
| PATCH `/api/orders/:id` | owner, area_manager, store_manager, cashier | `storeAllowed`；且仅 `status='open'` 可改（否则 409 `ORDER_NOT_OPEN`） |
| POST `/api/orders/:id/payments` | owner, area_manager, store_manager, cashier | `storeAllowed` |
| POST `/api/orders/:id/close` | owner, area_manager, store_manager, cashier | `storeAllowed` |
| POST `/api/orders/:id/refund` | owner, area_manager, store_manager, **accountant** | `storeAllowed`（注意：**无 cashier**，退款收银员做不了，需会计/店长以上） |
| POST `/api/orders/:id/void` | owner, area_manager, store_manager | `storeAllowed`（**无 cashier、无 accountant**，作废权限最高） |

- **无 `SELF_ONLY`**：本域所有端点都不限制到「本人」，权限粒度是角色 + 门店。SELF_ONLY 出现在员工域（如 L2171），与收银订单无关。
- **客户门户（customer 角色）**：本域 8 个端点**均不开放给 `customer`**。客户门户对订单只有只读/自助路径，不在 `registerOrders` 内（推断：客户侧路由在其它 register 域，本文件本段未出现 customer 角色的下单/收款入口）。

### 链路

数据流（`web 单据/收银页 / POS → 端点 → 表 → 外部`）：

- **下单**：`收银台(web /cashier 或 POS) → POST /api/orders → insertRow(orders) + 循环 insertRow(order_items) + createCommissionForItem→commission_entries → recalcOrder(orders) → audit_logs`。GST 率来自 `stores→entities.gst_registered` 决定是否计税，再读 `settings(key='gst_rate_bps')`（`currentGstRate` L434，缺省 900）。**不调外部**。
- **幂等开单**：`POST /api/orders 带 idempotency_key → SELECT orders WHERE idempotency_key → 命中则直接 recalc 旧单返回 idempotent:true`（L1282-1285），不重复建单。
- **改单**：`web 单据页 → PATCH /api/orders/:id → patchRow(orders) → recalcOrder → audit`。
- **线下/储值卡收款**：`收银 → POST /api/orders/:id/payments →（card_id 时）SELECT member_cards 预校验归属+余额 → DB.batch([INSERT payments, UPDATE member_cards 扣减, INSERT card_transactions]) → recalcOrder → audit`。**不调 PSP**（PSP 走 `/checkout` 支付域）。
- **结单**：`收银 → POST /api/orders/:id/close → recalcOrder → patchRow(orders status) → patchRow(appointments completed) → UPDATE commission_entries=approved → creditCardsForClosedOrder（开卡/充值→member_cards+card_transactions） → audit`。
- **退款**：`web/会计 → POST /api/orders/:id/refund → 算可退额 → insertRow(refunds) → UPDATE commission_entries=voided → （储值卡付款则）createCardTxn 回充 member_cards → recalcOrder → audit`。
- **作废**：`店长以上 → POST /api/orders/:id/void → DB.batch([orders, payments, commission_entries 三表置 voided]) → 循环 createCardTxn 回充所有储值卡付款 → audit`。
- **外部交互**：本域端点**不直接调 PSP，也不调打印代理**（端口 19911 的打印是前端/收银本地行为，不在这些 API 内）。唯一对外是间接的：在线收款由支付域 `/checkout`→HitPay/Stripe/mock，回调由 `/api/webhooks/:provider` 写 `payments` 后**复用本域的 `recalcOrder` + `creditCardsForClosedOrder`** 自动结单（L1907-1912）。

### 储存

涉及表与关键字段（R=读 / W=写）：

- **orders**（R/W）：写 `id, order_no, entity_id, store_id, customer_id, appointment_id, business_date, opened_at, status, idempotency_key, created_by`；recalc 回写 `subtotal_cents, item_discount_cents, taxable_amount_cents, gst_cents, total_cents, paid_cents, balance_due_cents, updated_at`；close 写 `closed_at`；void 写 `voided_at, voided_by, void_reason`。状态机：`open→closed/unpaid→refunded`，或 `open→voided`。
- **order_items**（R/W）：`line_no, item_type(service/product/card_topup/card_sale…), service_id, product_id, card_type_id, description_snapshot, staff_id, quantity, unit_price_cents, gross_cents, discount_cents, net_cents, gst_cents, commission_eligible, status(active/voided)`。
- **payments**（R/W）：`order_id, store_id, payment_method_id, card_id, amount_cents, reference_no, paid_at, status(posted/voided), created_by`。
- **refunds**（R/W）：`order_id, payment_id, store_id, amount_cents, reason, status(refunded), requested_by, approved_by, approved_at, refunded_at`。
- **member_cards**（R/W）：扣/充 `balance_cents, total_topup_cents, total_spend_cents`；card_sale 新建卡写 `card_no, card_type_id, store_id, entity_id, opened_at, status='active'`。
- **card_transactions**（W）：`card_id, customer_id, store_id, order_id, payment_id, txn_type(spend/topup/refund/adjustment), amount_cents, bonus_amount_cents, balance_after_cents, reason, created_by`。
- **commission_entries**（R/W）：开单写 draft（`base_amount_cents, rate_bps, fixed_amount_cents, commission_cents, status, calc_json`）；close→approved；refund/void→voided（refund 还把 `commission_cents=0`）。
- **commission_rules**（R）、**appointments**（W：`status='completed', completed_order_id`）、**stores/entities**（R：取 `entity_id, gst_registered`）、**settings**（R：`gst_rate_bps`）、**payment_methods**（R：method 文本→method_type→id 回落）、**customers**（R：列表 LEFT JOIN 取 `display_name`）、**audit_logs**（W：每个写操作落审计）。

**事务边界（DB.batch 原子）**：
- payments 储值卡付款：`[INSERT payments, UPDATE member_cards 扣减(带 balance>=? 守卫), INSERT card_transactions]`（L1420-1428）。
- void：`[UPDATE orders, UPDATE payments, UPDATE commission_entries]` 三表一批（L1507-1511）。
- `createCardTxn` 内单条 `UPDATE member_cards` 用 `balance_cents + ? >= 0` + `customer_id` 双守卫，靠 `meta.changes` 判定成败（非 batch，但是条件 UPDATE 保证不透支/不越权）。
- **注意**：refund 与 close 中部分写操作是顺序 `prepare().run()` + `insertRow`，非单一 batch（推断：依赖 D1 单连接、且 createCardTxn 自带守卫，未包成一个 batch）。

**唯一键/幂等**：
- `orders.idempotency_key` 唯一：POST /api/orders 命中即返回旧单（L1282）。
- 退款额度幂等：refund 用 `SUM(posted付款) − SUM(已退) = refundable`，超额 422 `REFUND_EXCEEDS_PAID`（L1467-1468）。
- 储值卡防超付：付款时 `member_cards … balance_cents >= ?`，余额不足 422 `CARD_INVALID_OR_INSUFFICIENT`（L1401）。

**字段别名（单据页用）**：GET `/api/orders`（L1268）把内部列名映射成单据页字段：`order_no AS order_number`、`opened_at AS transaction_at`、`subtotal_cents AS gross_cents`、`(item_discount_cents + order_discount_cents) AS discount_cents`、`total_cents AS net_cents`、`CASE WHEN status='refunded' THEN 'refund' ELSE 'consume' END AS kind` 与 `… AS is_refund`、`customers.display_name AS customer_name`。

### 合规

- **GST**：行级 `gstCents`（L428）支持 `exempt/exclusive/inclusive` 三模式，默认 inclusive（价格含税，`gst_cents` 仅作税额拆分上报、不另加到 POS 行总价，见 L462-465 注释）。税率由 `entities.gst_registered` 控制是否计税 + `settings.gst_rate_bps`（缺省 900 = 9%，**此处仅记录代码缺省值，未编造**）。recalcOrder 对 `gst_cents` 按折扣比例等比缩放（L471），保证折后税额一致——这是 GST 申报口径的关键。
- **审计（PDPA/内控）**：每个写端点都落 `audit_logs`（`order.create/update/close/refund/void`、`payment.create`），含 store/entity/reason/old/new JSON，构成订单全生命周期可追溯链；GET `/api/orders/:id` 直接回显最近 50 条审计。
- **PDPA（客户数据）**：订单关联 `customer_id`、列表 JOIN `customers.display_name`，涉及个人数据展示，受门店范围 `storeScopeSql` 约束（非本店看不到客户名）。
- **储值卡（预付/消费者保护）**：扣减/回充走 `createCardTxn` 唯一入口，带防透支 + 归属校验 + `balance_after_cents` 快照，退款/作废强制回充卡金，避免预付余额丢失。
- **CPF/IR8A/SDL**：本域**无直接合规面**——本域只产生 `commission_entries`（佣金计提/审批/作废），佣金→工资→CPF/IR8A/SDL 的换算属薪酬域，订单端点不触碰 CPF/IR8A/SDL 字段。

---

## 5. 支付集成(provider 无关)

本域代码集中在 `registerPayments`(routes.ts L1787-1917)以及它依赖的 provider 适配器层(L1532-1742):`PaymentProvider` 接口、`hmacSha256Hex`、`mockProvider`、`hitpayProvider`、`stripeProvider`、`PAYMENT_PROVIDERS`、`resolvePaymentMethodId`,以及结单时的 `recalcOrder`(L444)与 `creditCardsForClosedOrder`(L1745)。核心设计:把"在线收款"抽象成 adapter 的两步 `createCheckout` / `verifyWebhook`,换 PSP 不动 checkout→webhook→结单 主链路。

### 功能清单

- **发起在线收款**:为某订单建一笔 `pending` 的 payment_intent,经 adapter 调 PSP,返回收款二维码 / 跳转链接。`POST /api/orders/:id/checkout`(L1789)。
  - 金额:body 传 `amount_cents`;若 ≤0 则 `recalcOrder` 取 `balance_due_cents` 兜底(L1797-1801),仍 ≤0 返 422 `AMOUNT_REQUIRED`。
  - 收款方式 `method` 默认 `paynow`(L1803);provider 取 body `provider` → env `PAYMENT_PROVIDER` → `mock`(L1805),未知 provider 返 400 `UNKNOWN_PROVIDER`(L1807)。
  - PSP 调用异常时把 intent 标 `failed`;凭据未配置(`PROVIDER_NOT_CONFIGURED:*`)返 **501**,其余 PSP 报错返 **502**(L1826-1831)。
- **轮询支付状态**:收银端查某订单全部 intent(pending→paid 进展),按 `created_at DESC`。`GET /api/orders/:id/intents`(L1854)。
- **PSP 回调入口**:无登录态,靠 adapter 验签;验签通过→定位 intent→写 posted payment→`recalcOrder`→余额清零则自动结单。`POST /api/webhooks/:provider`(L1870)。
- **适配器接口 `PaymentProvider`**(L1532-1547):`createCheckout` 返回 `{externalRef, checkoutUrl?, qrData?, raw?}`;`verifyWebhook` 返回 `{valid, externalRef?, paid?, amountCents?, raw?}`。换 PSP 只实现这两个方法,主链路代码不变。
- **provider 注册表 `PAYMENT_PROVIDERS`**(L1713-1717):`mock` / `hitpay` / `stripe` 三个 key。
  - `mockProvider`(L1562):无外部依赖,沙箱跑通整条闭环;createCheckout 返回占位 `MOCKQR|...` 二维码与 `mock://pay?...` 链接;verifyWebhook 若设了 `MOCK_WEBHOOK_SECRET` 则校验回调头 `x-mock-secret`,解析 body 的 `external_ref`/`ref` 与 `status`。
  - `hitpayProvider`(L1593):真实实现,POST `${HITPAY_API_BASE||https://api.hit-pay.com/v1}/payment-requests`,头 `X-BUSINESS-API-KEY`;按 method 映射 `paynow_online`/`atome`/`card`;无 `HITPAY_API_KEY` 抛 `PROVIDER_NOT_CONFIGURED:HITPAY_API_KEY`。验签:form-urlencoded 取出 `hmac`,其余字段按 key 排序拼接后用 `HITPAY_SALT` 做 HMAC-SHA256 比对;`status==='completed'` 视为已付;无 `HITPAY_SALT` 抛 `PROVIDER_NOT_CONFIGURED:HITPAY_SALT`。
  - `stripeProvider`(L1653):真实实现,POST `https://api.stripe.com/v1/checkout/sessions`(`Authorization: Bearer ${STRIPE_SECRET_KEY}`),`mode=payment`、`payment_method_types` 按 method 选 `paynow`/`card`、`currency=sgd`;无 `STRIPE_SECRET_KEY` 抛 `PROVIDER_NOT_CONFIGURED:STRIPE_SECRET_KEY`。验签:解析 `Stripe-Signature` 头取 `t`/`v1`,用 `STRIPE_WEBHOOK_SECRET` 对 `${t}.${rawBody}` 做 HMAC-SHA256 比对;`type==='checkout.session.completed'` 且 `payment_status==='paid'`/`status==='complete'` 视为已付;无 `STRIPE_WEBHOOK_SECRET` 抛 `PROVIDER_NOT_CONFIGURED:STRIPE_WEBHOOK_SECRET`。
- **`hmacSha256Hex`**(L1549):WebCrypto `crypto.subtle` 做 HMAC-SHA256,hitpay/stripe 验签共用。
- **`resolvePaymentMethodId`**(L1720):把 method 文本(visa/master/credit/debit/member/paynow/nets/voucher/atome/grab/bnpl…)正则映射成 `payment_methods.method_type`,查 `is_active=1 ORDER BY sort_order LIMIT 1`;查不到回落到任意启用方法;再无则返 null(webhook 处会返 422 `NO_PAYMENT_METHOD`)。

### 权限

- `POST /api/orders/:id/checkout`:`guard(c, ["owner","area_manager","store_manager","cashier"])`(L1790)。加 `storeAllowed(user, order.store_id)`,跨店返 403 `SCOPE_MISMATCH`(L1795)。
- `GET /api/orders/:id/intents`:同上四角色 + `storeAllowed`(L1855、L1860)。
- `POST /api/webhooks/:provider`:**无 guard、无登录态**(L1870 起没有 `guard`/`storeAllowed`),信任完全来自 adapter 的验签(`verified.valid`,验不过返 401 `INVALID_SIGNATURE`,L1885)。这是面向 PSP 服务器到服务器回调的公开端点。
- `guard` 内含通用约束:未登录 401 `UNAUTHORIZED`、角色不符 403 `ROLE_FORBIDDEN`、首登未改密 403 `PASSWORD_CHANGE_REQUIRED`(L367-379)。`storeAllowed` 对 global-store 用户(owner/area_manager 类)放行,否则要求 `storeId ∈ user.storeIds`(L381-385)。
- 无 `SELF_ONLY`。**客户门户(customer 角色)**:本域三个端点均不含 `customer`,客户门户无法直接发起或查询 payment intent / webhook;客户侧付款入口是 adapter 返回的 `checkout_url`/`qr_data`(指向 PSP 托管页),不经本 API 鉴权。

### 链路

- 发起收款:`收银端(web /cashier)→ POST /api/orders/:id/checkout → 读 orders → insertRow payment_intents(status=pending) → provider.createCheckout → 外部 PSP(hitpay/stripe;mock 不外调)→ patchRow payment_intents(external_ref/checkout_url/qr_data/raw_json) → audit_log(payment.checkout) → 返 intent_id+收款码/链接`(L1793-1850)。
- 轮询:`收银端 → GET /api/orders/:id/intents → 读 orders + payment_intents → 返回 items`(无外部调用,L1858-1866)。
- 顾客付款(链路外):`顾客手机 → checkout_url/qr_data → PSP 托管收银页 → 付款`(本 API 不参与)。
- 回调结单:`PSP 服务器 → POST /api/webhooks/:provider → provider.verifyWebhook(验签) → 读 payment_intents(by provider+external_ref) → 读 orders → resolvePaymentMethodId(读 payment_methods) → DB.batch[ UPDATE payment_intents SET paid + INSERT payments(posted) ] → recalcOrder(读 order_items/payments/refunds, 写 orders) → 若 balance_due_cents≤0: patchRow orders(closed) + UPDATE commission_entries(approved) + patchRow appointments(completed) + creditCardsForClosedOrder(读 order_items, 读/写 member_cards + 写 card_transactions) → audit_log(payment.webhook) → 返 order`(L1870-1916)。webhook 路径不调打印机;打印代理(19911)在本域之外。

### 储存

- **payment_intents**(写主):checkout 时 `insertRow` 写 `id, order_id, store_id, provider, method, amount_cents, external_ref(初始 null), status='pending', created_by, created_at, updated_at`(L1810-1822),随后 `patchRow` 回填 `external_ref/checkout_url/qr_data/raw_json`(L1833-1839)。失败置 `status='failed'`。webhook 置 `paid`/`failed`。状态机 CHECK 约束:`pending|paid|failed|expired|canceled`(schema.sql L1148)。**唯一键 `UNIQUE(provider, external_ref)`**(schema.sql L1155),webhook 按 `(provider, external_ref)` 定位 intent(L1887)。
- **payments**(写):webhook 在 `DB.batch` 里 `INSERT`,字段 `id, order_id, store_id, payment_method_id, card_id(null), amount_cents, reference_no(=external_ref), paid_at, status='posted', created_by, created_at, updated_at`(L1905)。`amount_cents>0` 与 `status IN (posted,voided,refunded)` 为 schema CHECK(schema.sql L665、L672)。
- **payment_methods**(读):`resolvePaymentMethodId` 按 `method_type` + `is_active=1 ORDER BY sort_order` 查 id(L1739-1740)。
- **orders**(读/写):checkout 读校验 store;webhook 读单,结单后 `recalcOrder` 写 `subtotal/item_discount/taxable/gst/total/paid/balance_due_cents`,余额清零再 `patchRow status='closed', closed_at`(L1907-1909)。
- **commission_entries**(写):结单时 `UPDATE ... SET status='approved' WHERE order_id=?`(L1910)。
- **appointments**(写):若 `recalced.appointment_id` 存在,置 `status='completed', completed_order_id`(L1911)。
- **order_items / member_cards / card_transactions**(读/写):`creditCardsForClosedOrder` 读 `order_items`(`card_topup`/`card_sale`),按 `customer_id`(+`card_type_id`)查/新建 `member_cards`,再经 `createCardTxn` 原子更新 `member_cards` 余额并写 `card_transactions`(`txn_type='topup'`,L1745-1784、L1919-1958)。`member_cards` 更新用 `WHERE ... AND balance_cents+? >= 0` 并校验 `meta.changes===1`,防超扣/越权(L1937-1940)。
- **refunds**(读):`recalcOrder` 读 `status='refunded'` 的退款冲减已付(L472-474)。
- **audit_log**(写):checkout 记 `payment.checkout`,webhook 记 `payment.webhook`(L1840、L1914)。
- **事务边界**:webhook 的"intent 置 paid + 写 payment"用单个 `c.env.DB.batch([...])` 原子提交(L1903-1906);其后的 recalc/结单/记佣金/卡充值为顺序非单事务调用(推断:D1 batch 仅覆盖该两条语句,后续步骤不在同一 batch 内)。`createCardTxn` 的余额更新与流水写入是两步非 batch(L1937-1957,推断非原子)。
- **幂等**:① intent 已 `paid` 直接早返 `{ok:true, already:true}`(L1889);② `UPDATE payment_intents SET status='paid' ... WHERE id=? AND status='pending'`,并发重复回调只有一条命中(L1904);③ `UNIQUE(provider, external_ref)` 保证同一 PSP 引用在 intent 维度唯一。

### 合规

- **PDPA**:webhook 公开端点不返回客户 PII;intent/payment 仅落 `created_by`(收银员)、`reference_no`、PSP 原始回调 `raw_json/rawBody`。`raw_json` 存 PSP 原始负载(hitpay form / stripe event),(推断)可能含付款人姓名/邮箱等 PSP 侧字段,属 PDPA 个人数据留存面;敏感卡号不落库(card-present 由 PSP 托管页处理)。
- **GST**:本域不直接算税,但 webhook 自动结单触发 `recalcOrder` 写回 `gst_cents`(GST-inclusive 模型,税额为申报分量不上浮,L462-465),`payments.amount_cents` 是含税实收,构成 GST 申报与对账的实收侧来源。
- **审计**:checkout/webhook 均写 `audit_log`(`payment.checkout` / `payment.webhook`),含 provider、金额、external_ref,满足收款动作可追溯。
- **储值卡/预收**:结单经 `creditCardsForClosedOrder` 把 `card_topup`/`card_sale` 入 `member_cards` 余额并记 `card_transactions`,涉及预收负债(deferred revenue)口径,与卡域共用同一真相。
- **CPF/IR8A/SDL**:本域不直接处理薪酬/公积金;仅间接通过结单把 `commission_entries` 置 `approved`,佣金后续才进薪酬域,本域无直接 CPF/IR8A/SDL 合规面。

---

## 6. 会员与储值卡

> 代码依据:`/mnt/d/claude-code-cli/wsl/projects/salon-os/api/src/lean/routes.ts`;表结构依据:`/mnt/d/claude-code-cli/wsl/projects/salon-os/api/db/schema.sql`。本域核心路由在 `registerCustomers`(L1960-2068)、客户门户(L715-760)、以及 `/api/members` 兼容路由(L797-832);卡的真实充值/消费/退款入账逻辑跨域,落在订单结算与支付流程(`creditCardsForClosedOrder` L1745-1785、支付 L1390-1428、退款 L1490/1515),通过共享辅助函数 `createCardTxn`(L1919-1958)写卡。

### 功能清单

会员/客户(staff 侧,`registerCustomers`):
- `GET /api/customers`(L1961) — 按 `q` 模糊搜会员(`display_name`/`phone_e164`),每行附带聚合储值卡余额 `card_balance_cents = SUM(member_cards.balance_cents)`,`ORDER BY updated_at DESC LIMIT 300`。
- `POST /api/customers`(L1982) — 新建会员;字段 `display_name`(默认 "Walk-in customer")、`phone_e164`、`email`、`birthday`、`preferred_language`、`home_store_id`、`source`(默认 "manual")、`marketing_consent`、`notes`。
- `GET /api/customers/:id`(L2007) — 会员详情聚合:`customer` 主记录 + `customer_notes` + `appointments`(LIMIT 100)+ `orders`(LIMIT 100)+ `member_cards`(按 `opened_at DESC`)+ `card_transactions`(LIMIT 100)。
- `PATCH /api/customers/:id`(L2025) — 改会员资料(同上字段子集 + 可改 `home_store_id`);审计 action 为 `customer.update_sensitive`。
- `POST /api/cards/:id/adjust`(L2050) — 对单张储值卡做人工金额调整(`txn_type='adjustment'`),`reason` 必填(缺则 422 REASON_REQUIRED),走 `createCardTxn`;失败返回 409。

兼容/列表路由:
- `GET /api/members`(L797) — web 端会员列表(lean 实为 customers);分页(`page`/`limit`,limit 上限 100),每行附 `spent = SUM(orders.total_cents)`;返回 `nric_masked/tier/last_visit_date` 恒为 null(占位)。

客户门户(customer-facing,L715-760):
- `POST /api/customer/login`(L715) — 客户用 `phone`+`password` 登录;首次登录(无 `password_hash`)即设密(<6 位拒绝 PASSWORD_TOO_SHORT),否则校验;签发 `role/lean_role="customer"` 的 JWT,写 HttpOnly cookie `salon_customer_session`(Max-Age 30 天)。
- `GET /api/customer/me`(L740) — 客户自查:校验 `salon_customer_session` cookie 的 JWT(role 必须为 customer);返回本人 `card_balance_cents`(SUM member_cards.balance_cents)、最近 10 条 `appointments`、最近 10 条 `orders`。
- `POST /api/customer/logout`(L756) — 清除客户 cookie。

未在 lean 实现的相关能力(代码事实):储值卡的开卡/充值/消费/退款没有独立 REST 端点,均由订单流程驱动(见链路);`customer_notes` 只有读、无写端点;`member_card_types` 无管理端点;`customer_value_lots`/`customer_value_movements` 两表在 schema 中定义但 **lean routes 中无任何读写**(grep 确认 0 处)。

### 权限

staff 侧全部经 `guard(c, roles)`(L367):先 `resolveUser` 取 JWT,再 `can()` 校角色,且若 `passwordChangedAt` 为空会强制 403 PASSWORD_CHANGE_REQUIRED。

- `GET/POST/GET:id/PATCH /api/customers*`(L1962/1983/2008/2026):guard 角色 `["owner","area_manager","store_manager","cashier"]`。`POST` 用 `storeAllowed(user, home_store_id)` 校验,跨店写 403 SCOPE_MISMATCH;`GET:id`/`PATCH` 用 `storeAllowed(user, customer.home_store_id)` 限本店;`GET` 列表用 `scopeForStore`+`storeScopeSql(scope,"c.home_store_id")` 做行级 store 过滤。
- `POST /api/cards/:id/adjust`(L2051):guard `["owner","area_manager","store_manager","accountant"]`(注意:含 accountant、不含 cashier);先查卡的 `store_id` 再 `storeAllowed`,跨店 403。
- `GET /api/members`(L798):guard `["owner","area_manager","store_manager","cashier"]` + `storeScopeSql`。

客户门户(L715-760)**不走 `guard`,也不在 `ALL_ROLES` 内**(`ALL_ROLES` L21-29 仅含 7 个 staff 角色,无 customer):它用独立 cookie `salon_customer_session` + `verifyJwt` 手工校验,且强制 `payload.role === "customer"`。`/api/customer/me` 天然 SELF_ONLY —— 只用 JWT 里的 `sub` 查本人数据,无法越权看他人。本域无显式 `SELF_ONLY` 常量分支(routes.ts 中 SELF_ONLY 仅出现在 staff 域 L2171)。

### 链路

会员搜索/详情:`web 会员页/收银台 → GET /api/customers(或 /api/members) → 读 customers (+聚合 member_cards/orders) → 无外部调用`。

新建/改会员:`web/收银 → POST|PATCH /api/customers → 写 customers + 写 audit_logs → 无外部`。会员详情读:`→ GET /api/customers/:id → 读 customers + customer_notes + appointments + orders + member_cards + card_transactions`。

储值卡充值/开卡(主路径,非独立端点):`收银结单(订单含 item_type card_topup/card_sale)→ /api/orders/:id/close 或 PSP webhook 自动结单 → creditCardsForClosedOrder(L1745) → 找/建 member_cards(card_sale 且有 card_type_id 时新开卡)→ createCardTxn(type='topup', L1782) → 写 member_cards(balance_cents += amt)+ card_transactions`。

储值卡消费:`收银 → POST /api/orders/:id/pay(method 含 member/储值/card_balance,带 card_id)→ 校验卡余额(L1401)→ DB.batch([insert payments, UPDATE member_cards balance-=amt, INSERT card_transactions txn_type='spend' amount=-amt])(L1420-1428)`。

储值卡退款:`收银 → POST /api/orders/:id/refund 或 void → 若原支付走 member_card → createCardTxn(type='refund', L1490/1515) → 回充 member_cards + 写 card_transactions`。

人工调卡:`管理/会计 → POST /api/cards/:id/adjust → createCardTxn(type='adjustment') → 写 member_cards + card_transactions + audit_logs`。

客户门户:`客户手机浏览器 → POST /api/customer/login(写/校 customers.password_hash)→ GET /api/customer/me → 读 customers + member_cards(SUM balance)+ appointments + orders`。

外部依赖:本域**不直接**调 PSP 或打印机;PSP 仅在上游订单/支付域出现(储值卡充值依赖 PSP webhook 回调触发的自动结单)。

### 储存

- `customers`(schema L364):写 `display_name/phone_e164/email/birthday/preferred_language/home_store_id/source/marketing_consent/notes/created_at/updated_at`;门户额外写 `password_hash`(L726);`legacy_id` UNIQUE;`status` CHECK(active/blocked/merged/inactive);`marketing_consent` 0/1。
- `customer_notes`(L384):**只读**(GET:id 聚合);字段 `note_type`(general/service/allergy/private/warning)、`visibility`(staff/manager/private)。lean 无写入。
- `member_card_types`(L448):卡种模板(card_kind: stored_value/package/times_card;`face_value_cents/sale_price_cents/bonus_value_cents/valid_days/can_transfer/can_refund`)。本域**只通过 `member_cards.card_type_id` 引用,无 CRUD**;`bonus_value_cents` 在结单充值时未被读取使用。
- `member_cards`(L466):读 `balance_cents/bonus_balance_cents/total_topup_cents/total_spend_cents/status/store_id/customer_id`;写发生在 createCardTxn(L1937-1939)与支付/退款的 UPDATE;`card_no` UNIQUE;CHECK 约束保证四个 *_cents ≥ 0(余额不能为负)。开卡时 `bonus_balance_cents` 恒置 0(L1774)。
- `card_transactions`(L678):每笔卡变动一行;`txn_type` CHECK(issue/topup/bonus/spend/refund/adjustment/expire/transfer);写 `amount_cents`(spend 为负)、`bonus_amount_cents`(代码中**恒为 0**)、`balance_after_cents`、`reason`、`created_by`、`order_id`/`payment_id`。CHECK `balance_after_cents >= 0`。
- `customer_value_lots`(L724)/`customer_value_movements`(L762):FIFO 批次成本/GST 递延的精细化储值核算表,字段含 `gst_treatment`(non_gst_legacy/stored_value_defer_to_redemption/specified_package_taxed_at_sale/taxed_at_redemption/exempt)、`refund_basis`、`remaining_net_basis_cents` 等。**lean routes 中完全未读写**(grep 0 处);当前储值仅用 member_cards 的余额字段,未做批次/净值核算。(推断)这是为更严谨的 GST/退款净值预留但尚未接线的 schema。

事务边界/幂等:
- 卡消费写入用 `c.env.DB.batch([...])`(L1428)原子提交 payments + member_cards 扣减 + card_transactions。
- 余额安全靠条件 UPDATE 实现乐观并发:`createCardTxn` 用 `WHERE ... AND balance_cents + ? >= 0`(L1938)并断言 `meta.changes === 1`,否则抛 CARD_BALANCE_NEGATIVE_OR_OWNERSHIP;支付扣款用 `WHERE ... AND balance_cents >= ?`(L1425)。同时校验 `customer_id` 防越权扣他人卡。
- 唯一键:`customers.legacy_id`、`member_cards.card_no`。无显式幂等键(card_transactions 无 UNIQUE 业务键),(推断)重复结单/重复 webhook 的去重依赖上游订单状态控制,本域未见去重逻辑。

### 合规

- **PDPA(客户个人数据)**:`customers` 存 `phone_e164/email/birthday/preferred_language` 等 PII 及 `marketing_consent`(营销同意,0/1);`customer_notes` 支持 `allergy/private` 等敏感分类与 visibility 分级。`PATCH /api/customers` 审计 action 标为 `customer.update_sensitive`(L2046),即 PII 改动入 `audit_logs`(谁/何时/旧新值);门户 `password_hash` 仅存哈希(`hashPassword`),不存明文。`storeAllowed` 限制跨店读取客户 PII。`/api/members` 返回的 `nric_masked` 占位为 null —— 当前未采集/不暴露 NRIC(降低 PDPA 暴露面)。
- **审计**:会员创建/改资料/卡调整均写 audit_logs(`customer.create`/`customer.update_sensitive`/`card.adjust`),满足可追溯。
- **GST**:储值卡的 GST 处理(充值时递延 vs 兑付时计税)在 schema 层由 `customer_value_lots.gst_treatment` 设计,但 lean 未启用该表 —— 当前储值充值/消费在本域**不直接产生 GST 计算**(GST 在订单结算域处理)。(推断)IRAS 对储值卡 "stored_value_defer_to_redemption"(充值不计税、兑付计税)的合规要求目前未由本域强制执行。
- **CPF/IR8A/SDL**:与本域无关(属薪资/雇员域)。无直接合规面。

---

## 7. 考勤与打卡

> 范围:`registerStaffAttendance`(routes.ts L2107-2352)+ 聚合函数 `rebuildAttendanceDay`(L2354-2391)+ 跨域引用(`/api/staff/:id` 的 attendance 子查询 L2179、`/api/reports/staff/attendance` L789、`/api/attendance/export` L3105、可用性检查里读 `staff_time_blocks` L1128-1136)。所有路径基于真实代码,推断点已标注。

### 功能清单

逐个端点(方法 + 路径 + file:line + 一句话):

- **GET `/api/attendance`**(L2259):列出 `attendance_days`,按 `work_date DESC`,LIMIT 500,带 store 范围过滤。
- **POST `/api/mobile/clock`**(L2273):移动端打卡核心端点。写一条 `attendance_logs`(`source='mobile'`,可带 `device_id/lat/lng/photo_key`),随后 `rebuildAttendanceDay` 重算当日 `attendance_days`,返回 log + 当日聚合。`event_type` 默认 `clock_in`(可传 `clock_out` 等)。
- **POST `/api/attendance/fix`**(L2306):管理员补卡/纠错。强制要求 `reason`(缺失返回 422 `REASON_REQUIRED`),写一条 `attendance_logs`(`source='admin'`)再重算当日。
- **POST `/api/attendance/approve`**(L2331):对单个 `attendance_day` 审批,可覆写 `ot_minutes`/`unpaid_minutes`,把 `status` 置为 `approved`。
- **GET `/api/attendance/export`**(L3102-3119 循环注册):导出契约占位,当前固定返回 `{ ok:true, export_url:null, message:"Export job contract is registered; file generation is next step." }`,**未真正生成文件**。
- **GET `/api/reports/staff/attendance`**(L789):考勤报表占位,固定返回 `{ from, to, store_id, rows: [] }`,**永远空 rows,未查任何表**。
- **GET `/api/staff/:id`**(L2164,属员工档案域但读考勤):员工档案里附带最近 60 条 `attendance_days`(L2179)。
- **POST `/api/attendance/clock-in`**(web 端 Next.js mock,`web/src/app/api/attendance/clock-in/route.ts`):**不是本 API 的路由**。`/m/clock` PWA 实际调用的就是这个 mock,内部用 `Math.random()` 模拟 IP 匹配,固定 `flagged=false / confidence=90`,**不写 D1、不调 API**。注释明确写"Phase 3 replaces this with the Hono Worker route"。

**缺口(代码事实)**:schema 里的 `staff_shifts`(排班)与 `leave_requests`(请假审批)两张表在 `routes.ts` 中**引用次数为 0**(grep 确认),没有任何创建/查询/审批端点。任务描述里的"shifts""leave_requests 审批"**当前未实现**。`attendance_days.shift_id` 外键存在但从不被写入(`rebuildAttendanceDay` 不设置 shift_id)。

### 权限

- **GET `/api/attendance`**:`guard(["owner","area_manager","store_manager","payroll_admin","staff"])`(L2260)。经 `scopeForStore` + `storeScopeSql(scope,"store_id")` 做门店过滤;owner 为全局(`scopeForStore` 对 owner 返回 `all:true`);`staff` 角色也能进此端点,**但仅靠 store 范围过滤,没有 SELF_ONLY**——同店 staff 可看到同店所有人的 attendance_days(推断:这是越权读面,staff 看得到同事考勤)。
- **POST `/api/mobile/clock`**:`guard(ALL_ROLES)`(L2274,含 owner/area_manager/store_manager/cashier/staff/payroll_admin/accountant)。**强制本人逻辑**:`clockManager`(owner/area_manager/store_manager/payroll_admin)才可传 `body.staff_id` 替他人打卡;否则 `staffId` 只能取 `users.staff_id`(从 JWT 用户反查,L2277-2279)。门店校验 `storeAllowed(user, storeId)`,失败 403 `SCOPE_MISMATCH`(L2282)。注意 cashier/accountant 不在 clockManager 列表,只能给自己打卡。
- **POST `/api/attendance/fix`**:`guard(["owner","area_manager","store_manager","payroll_admin"])`(L2307)。双重范围校验 `storeAllowed(user, storeId) && staffAllowed(c, user, staffId)`(L2316);`staff`/`cashier`/`accountant` 无权。
- **POST `/api/attendance/approve`**:同上四角色(L2332),先按 `attendance_day_id` 反查 day 的 staff_id/store_id 再做 `storeAllowed && staffAllowed` 校验(L2343)。
- **GET `/api/attendance/export`**:`guard(["owner","area_manager","store_manager","payroll_admin","accountant"])`(L3115)。
- **GET `/api/reports/staff/attendance`**:同上五角色(L790)。
- **GET `/api/staff/:id`**:`guard([... ,"staff"])`(L2165),`staffAllowed` + 对 `staff` 角色额外 `SELF_ONLY`(L2169-2171:反查 `users.staff_id`,不等于路径 id 则 403 `SELF_ONLY`)。
- **scope 机制**:`storeAllowed`(L381)对 owner 永真,其余看 `user.storeIds`;`staffAllowed`(L2084)对 owner 永真,其余要求目标 staff 的 `primary_store_id` 或 `staff_store_assignments` 命中调用者门店且未失效。
- **客户门户(customer)**:JWT `customer` 角色**完全不出现在任何考勤端点的 guard 列表里**,客户无法访问本域,本域不含客户门户面。

### 链路

打卡(真实 API 路径)
`移动端调用方 → POST /api/mobile/clock → guard(ALL_ROLES) → 反查 users.staff_id 定本人 → storeAllowed → INSERT attendance_logs(source=mobile) → rebuildAttendanceDay() → SELECT attendance_logs(当日,未 void)聚合 → UPSERT attendance_days → audit(attendance.clock) → 返回 log+day`

补卡
`store_manager/manager → POST /api/attendance/fix → guard(4 roles) → 校验 reason/staff/store → INSERT attendance_logs(source=admin) → rebuildAttendanceDay() → audit(attendance.fix)`

OT 审批
`manager → POST /api/attendance/approve → 反查 attendance_days(staff_id,store_id) → storeAllowed && staffAllowed → patchRow attendance_days(ot/unpaid/status=approved) → audit(attendance.approve_ot)`

web 端打卡(实际现状)
`/m/clock PWA (clock-client.tsx) → 扫 QR(salonos://clock?sid=&pos=&t=&nonce=&sig=stub,clock-qr-dialog.tsx L129)→ 采集 deviceFp+GPS → POST /api/attendance/clock-in(Next.js mock route)→ Math.random 模拟信号 → 返回 flagged=false → 前端"软执行"恒显示成功`
**断点**:web `/m/clock` 不调 API 的 `/api/mobile/clock`,也不写 D1;QR 的 `sig=stub` 未做签名校验。收银台出 QR 的 `ClockQrDialog`(cashier-workspace.tsx 引用)。

外部依赖:本域**不调 PSP、不调打印代理(19911)**。仅 GPS/相机为前端浏览器能力(`device-fp.ts`、`scanner.ts`),且只进 mock。

### 储存

- **`attendance_logs`**(schema L217-234)。**写**:`/api/mobile/clock`(source=mobile,带 device_id/lat/lng/photo_key)、`/api/attendance/fix`(source=admin)。**读**:`rebuildAttendanceDay` 按 `staff_id + date(event_at) + voided_at IS NULL` 取当日全部事件。关键字段:`event_type`(CHECK in clock_in/clock_out/break_start/break_end)、`event_at`、`source`(CHECK mobile/web/admin/import)、`voided_at/voided_by/void_reason`(软删字段,**但代码中无任何 void 端点写入,只读 voided_at IS NULL**)。无唯一键,纯 append。
- **`attendance_days`**(schema L236-259)。**写**:`rebuildAttendanceDay`(UPSERT,有则 patch、无则 insert)、`/api/attendance/approve`(patch ot/unpaid/status)。**读**:`/api/attendance`、`/api/staff/:id`、daily-board 计数(L1068 查 `status='incomplete'`)。关键字段:`work_date`、`first_clock_in_at`、`last_clock_out_at`、`worked_minutes`(= lastOut-firstIn 毫秒/60000,L2363)、`scheduled_minutes/break_minutes/late_minutes/early_leave_minutes/ot_minutes/unpaid_minutes`(insert 时初始化 0,仅 ot/unpaid 可被 approve 改)、`status`(CHECK open/complete/incomplete/approved/locked;rebuild 时按是否齐全置 complete/incomplete)、`calc_json`、`locked_by_payroll_run_id`(payroll 锁字段,本域不写)、`shift_id`(外键 staff_shifts,**从不写入**)。**唯一键/幂等**:`UNIQUE (staff_id, work_date)`,`rebuildAttendanceDay` 据此先查 existing 决定 patch/insert,**实现幂等**(同一天重复打卡只更新同一行)。
- **`staff_time_blocks`**(schema L202-215)。本域**只读**:在排约可用性检查 `/api/availability` 类端点(L1128-1136)按 `store_id+staff_id+时间重叠`查 block 判忙闲。`block_type` CHECK in leave/break/training/manual_block/medical/other。本域**无写入端点**。
- **`staff_shifts`**(schema L184-200):**routes.ts 引用 0 次**,无读写,排班功能未落地。
- **`leave_requests`**(schema L261-278):**routes.ts 引用 0 次**,`status` 字段(pending/approved/rejected/cancelled)、`approved_by/approved_at` 全部存在于 schema,但**请假申请/审批端点不存在**,功能未落地。
- **`users`**:被读取以反查本人 `staff_id`(L2170、L2277)。
- **事务边界(DB.batch)**:本域**未使用** `DB.batch`。`/api/mobile/clock`/`fix` 的 "INSERT log + UPSERT day + audit" 是**多条独立写,非原子**(推断:若 rebuild 失败,log 已落库会出现孤儿事件;但因 rebuild 幂等,补一次打卡可自愈)。与"钱/卡写入用 batch"的规则不同——考勤写入不涉及金额,未走 batch。

### 合规

- **CPF/SDL/IR8A**:考勤本身不直接算 CPF/SDL/IR8A,但 `attendance_days.worked_minutes/ot_minutes/unpaid_minutes` 与 `locked_by_payroll_run_id` 是 payroll 计薪的上游输入(推断:OT/无薪分钟经 approve 后进薪资,薪资再触发 CPF/SDL/IR8A);本域只产出工时分钟数,锁定字段表明计薪后考勤会被 payroll run 锁。
- **MOM 工时/OT(本地法规)**:`/api/attendance/approve` 显式分离 `ot_minutes` 与 `unpaid_minutes`,`staff_employment_terms` 有 `ot_multiplier_bps/standard_hours_per_week=44`,对应新加坡工时/加班规则(推断:OT 审批是 MOM 合规面,但 OT 倍率计算不在本域)。
- **审计**:三个写端点全部 `audit(...)`——`attendance.clock`/`attendance.fix`(带强制 `reason`)/`attendance.approve_ot`,补卡与 OT 审批有审计痕迹,满足"谁改了考勤"的可追溯要求。
- **PDPA**:打卡采集 `lat/lng/photo_key/device_id`(员工地理位置/人脸照片/设备指纹),属个人数据,落 `attendance_logs`。代码层**未见**对这些字段的加密、脱敏或保留期清理(推断:PDPA 合规缺口——位置/照片明文长存,无删除机制;且 web mock 把 GPS 仅 console.log,未告知/未落库,真实链路下需评估同意与最小化)。
- **整体**:OT/无薪工时 → payroll 间接关联 CPF/SDL/IR8A;采集位置照片 → 触 PDPA;补卡/审批有审计。排班与请假(staff_shifts/leave_requests)无端点,故无对应合规执行面。

---



### 补充 · 员工档案管理(完整性校验补全)

> 本子域的 6 个端点在首轮深挖中被归到考勤域却遗漏,经对抗式完整性校验补回。它们与上面的打卡/排班同属 `registerStaffAttendance`,但管的是"人事档案"而非"出勤"。

**功能清单 / 权限**

| 端点 | 做什么 | guard 角色 |
|---|---|---|
| `GET /api/employees` (L834) | 员工列表(web 兼容路由,分页,store-scoped) | owner / area_manager / store_manager / payroll_admin / accountant |
| `GET /api/staff` (L2108) | 员工列表(lean 原生) | owner / area_manager / store_manager / payroll_admin / accountant |
| `POST /api/staff` (L2128) | 新建员工 | owner / area_manager / payroll_admin |
| `PATCH /api/staff/:id` (L2185) | 更新员工资料 | owner / area_manager / payroll_admin / store_manager |
| `POST /api/staff/:id/terms` (L2205) | 写雇佣条款 → `staff_employment_terms` | owner / payroll_admin |
| `POST /api/staff/:id/work-passes` (L2233) | 写准证 → `staff_work_passes` | owner / payroll_admin |

**储存**:`staff`(主档)、`staff_store_assignments`(门店归属)、`staff_employment_terms`(薪资/雇佣条款,供薪资域计算 CPF/SDL)、`staff_work_passes`(外籍准证,供 levy 计算)。

**合规**:`staff_employment_terms` 是提成薪资域计算的输入(底薪/CPF 身份);`staff_work_passes` 关联外劳 levy。准证与雇佣条款属敏感人事数据。

---

## 8. 提成与薪资

> 代码位置: 提成生成 `createCommissionForItem` (routes.ts:488-535)、域路由 `registerCommissionPayroll` (routes.ts:2393-2546)、payroll 重建 `buildPayrollItems` (routes.ts:2548-2725)、统筹成本 `calcActualStaffCost`/`resolveStaffCostRule` (routes.ts:2760-2873)、统算 `calcCpf` (2875-2912)、`calcSdl` (2914-2917)、`calcLevy` (2919-2933)。

### 功能清单

提成 (commission):
- `createCommissionForItem` (routes.ts:488) — 下单时按 order_item 生成一条提成分录, 命中 `commission_rules` 后写 `commission_entries` (status=draft)。非端点, 由 `POST /api/orders` 下单循环调用 (routes.ts:1336)。
- `GET /api/commission` (routes.ts:2394) — 列出 `commission_entries`(按 store scope 过滤, business_date 倒序 LIMIT 500)。
- `POST /api/commission/recalculate` (routes.ts:2404) — 对 `business_date BETWEEN period_start..period_end AND status='draft'` 的分录重算 `commission_cents`(rate_bps>0 用 `base_amount_cents*rate_bps/10000` 四舍五入, 否则取 `fixed_amount_cents`)。
- `POST /api/commission/approve` (routes.ts:2422) — 把 body 中 `entry_ids` 逐条 `patchRow` 置为 status=approved。
- 提成状态机另由订单流自动驱动: 结单 `POST /api/orders/:id/close` 把该 order 的分录批量 approved (routes.ts:1445); 线上支付 webhook 余额清零时同样 approved (routes.ts:1910); 退款 `POST /api/orders/:id/refund` 置 voided 且 `commission_cents=0` (routes.ts:1485); 作废 `POST /api/orders/:id/void` 置 voided (routes.ts:1510)。
- 提成规则 CRUD: `GET /api/settings/commission-rules` (routes.ts:3095)、`POST /api/settings/commission-rules` (routes.ts:3096), 经通用 `simpleList`/`createOrUpdateSimple` 读写 `commission_rules`。

薪资 (payroll):
- `GET /api/payroll/runs` (routes.ts:2432) — 列出全部 `payroll_runs`(period_start DESC)。
- `POST /api/payroll/runs` (routes.ts:2438) — 校验 `entity_id/period_start/period_end` 必填, 新建 status=draft 的 run, 然后调用 `buildPayrollItems` 重建明细。
- `GET /api/payroll/runs/:id` (routes.ts:2464) — 返回 run + `payroll_items` + `payroll_adjustments` + `cpf_calculations` + `sdl_calculations` + `levy_calculations`。
- `POST /api/payroll/runs/:id/recalculate` (routes.ts:2479) — 删除该 run 下 status=draft 的 items, 重跑 `buildPayrollItems`。
- `POST /api/payroll/runs/:id/adjustments` (routes.ts:2489) — 校验 `reason` 必填, 插入一条 `payroll_adjustments`(默认 adjustment_type=correction, status=approved, requested_by=approved_by=操作者)。
- `POST /api/payroll/runs/:id/approve` (routes.ts:2515 循环) — run 置 approved + 记 approved_by/approved_at。
- `POST /api/payroll/runs/:id/lock` (routes.ts:2515 循环) — run 置 locked + locked_at, 并把该 run 的 items 全部置 locked。
- `POST /api/payroll/runs/:id/mark-paid` (routes.ts:2515 循环) — run 置 paid + paid_at, items 全部置 paid。
- 薪资规则版本 CRUD: `GET /api/settings/payroll-rules` (routes.ts:3097)、`POST /api/settings/payroll-rules` (routes.ts:3098), 读写 `payroll_rule_versions`。

统算内核 (非端点):
- `calcCpf(gross, cpfStatus, dob, applyCeiling)` (routes.ts:2875) — OW 上限按 `applyCeiling` 取 `Math.min(gross,740000)` cents = S$7400; cpfStatus=exempt 或 gross<=0 返回 0; 年龄分档(55及以下 20%/17%, 55-60 18%/16%, 60-65 12.5%/12.5%, 65-70 7.5%/9%, 70以上 5%/7.5%, 单位 bps); SPR 第1年缴率 /4, 第2年 /2; employee 向下取整到整元(`Math.floor(.../100)*100`), employer 四舍五入到整元。
- `calcSdl(wage)` (routes.ts:2914) — `min(max(wage*0.25%, S$2), S$11.25)`, 即 cents `min(max(percent(wage,25),200),1125)`。
- `calcLevy(c, staffId, start, end)` (routes.ts:2919) — 取该 staff `mom_status='active'` 且未过期的最新 `staff_work_passes`; pass_type=sp → S$650 (65000 cents); pass_type=wp → higher_skilled S$300 否则 S$450; 其余(含本地 pr/citizen)→ 0。
- OW/AW 拆分 (routes.ts:2611-2613): basic_salary 走 OW(`calcCpf(basic,...,applyCeiling=true)`), commission 走 AW(`calcCpf(comm,...,applyCeiling=false)`, 不套上限), 两者 employee/employer 相加。

### 权限

- `GET /api/commission` / `POST /api/commission/recalculate` / `POST /api/commission/approve`: `guard(c, ["owner","area_manager","payroll_admin"])`。仅 `GET /api/commission` 额外做 `scopeForStore` + `storeScopeSql("store_id")` 限定可见门店(IDOR 修复点); recalculate/approve 无 store scope, 只按角色。
- `GET /api/payroll/runs` / `GET /api/payroll/runs/:id`: `["owner","payroll_admin","accountant"]`。
- `POST /api/payroll/runs` / `recalculate` / `adjustments`: `["owner","payroll_admin"]`。
- run 状态机分级 (routes.ts:2521): approve 与 lock 仅 `["owner"]`; mark-paid 为 `["owner","payroll_admin"]`。
- `commission-rules` 读 `["owner","payroll_admin","accountant"]`, 写 `["owner","payroll_admin"]`; `payroll-rules` 读 `["owner","payroll_admin","accountant"]`, 写 `["owner","payroll_admin"]`。
- 全局门店权限只有 owner(`GLOBAL_STORE_ROLES = {"owner"}`, routes.ts:37)。`scopeForStore`/`storeAllowed` 对 area_manager/payroll_admin/accountant 一律按其 `user.storeIds` 收窄; 无 storeIds 时 `GET /api/commission` 返回 `STORE_SCOPE_REQUIRED`(routes.ts:109)。
- IDOR 修复相关: `commission_entries` 列表已加 `storeScopeSql` 防跨店读; `GET /api/staff/:id` 的 commission/payroll_history 片段(routes.ts:2180-2181)前置 `staffAllowed` 门店归属校验(routes.ts:2084, 比对 primary_store_id 与 staff_store_assignments), 且当 `user.role==="staff"` 时强制 SELF_ONLY(只能看自己 `users.staff_id` 对应的 staff, routes.ts:2169-2172)。payroll/commission 主路由本身不接受 staff 角色(去掉了 staff 越权)。
- 客户门户(customer 角色): 提成与薪资域无任何端点对客户开放, 客户门户完全不触达本域。

### 链路

- 下单生成提成: 收银/web POS `POST /api/orders` → 每个 order_item 调 `createCommissionForItem` → 读 `commission_rules`(scope_type 优先级 staff>store>group, effective_from/to 命中) → 写 `commission_entries` status=draft。无外部调用。
- 结单 approved: 收银 `POST /api/orders/:id/close`(或线上支付 webhook 余额清零分支) → `UPDATE commission_entries SET status='approved' WHERE order_id=?`。webhook 路径同时驱动卡券入账, 但本域只动 commission_entries。
- 退款/作废 voided: `POST /api/orders/:id/refund` → `commission_entries.status='voided', commission_cents=0`; `POST /api/orders/:id/void` → 在 `DB.batch` 内连同 orders/payments 一起把 commission_entries 置 voided。
- payroll 重建: payroll 管理页 `POST /api/payroll/runs` 或 `…/recalculate` → `buildPayrollItems(c, runId)` → 读 `payroll_runs`(取 entity/store/period) → 读 active `staff`(可选 primary_store_id 过滤) → 逐人读 `staff_employment_terms`(最新生效一条) + 汇总 `commission_entries`(status in draft/approved, business_date in period) → 调 `calcCpf`/`calcSdl`/`calcLevy`(后者读 `staff_work_passes`) + `resolveStaffCostRule`(读 `payroll_rule_versions` rule_type='staff_cost') → 写 `payroll_items` + `cpf_calculations` + `sdl_calculations` → 回写 `payroll_runs` 汇总列。`A(payroll页) → POST /api/payroll/runs → buildPayrollItems → 读 staff/staff_employment_terms/commission_entries/staff_work_passes/payroll_rule_versions → 写 payroll_items/cpf_calculations/sdl_calculations → UPDATE payroll_runs 合计`。全程无 PSP/打印机等外部调用。
- run 审批/锁定/支付: payroll 页 → `…/approve|lock|mark-paid` → `patchRow(payroll_runs)` + 锁定/支付时批量更新 `payroll_items.status`。无外部调用。

### 储存

- `commission_rules`(读): `id, rule_type(fixed/百分比), rate_bps, fixed_amount_cents, scope_type(group/store/staff), scope_id, is_active, effective_from, effective_to`; 通过 `commission-rules` 端点全列写入(`createOrUpdateSimple` 按 pragma_table_info 白名单列)。
- `commission_entries`(读写): `id, order_id, order_item_id, staff_id, store_id, business_date, rule_id, base_amount_cents, rate_bps, fixed_amount_cents, commission_cents, status(draft/approved/voided), calc_json, created_at, updated_at`。状态更新均为单条 `UPDATE … WHERE order_id=?`(close/refund 为独立语句); void 分支在 `DB.batch` 中与 orders/payments 同事务(routes.ts:1507-1511)。
- `payroll_runs`(读写): `id, entity_id, store_id, period_start, period_end, status(draft/approved/locked/paid), rule_version_ids_json, prepared_by, approved_by, approved_at, locked_at, paid_at` + 汇总列 `gross_cents, employee_cpf_cents, employer_cpf_cents, sdl_cents, foreign_worker_levy_cents, net_pay_cents, company_cost_cents, quota_credit_cents, quota_consumption_cost_cents, actual_staff_cost_cents`。
- `payroll_items`(读写): `id, payroll_run_id, staff_id, entity_id, primary_store_id, basic_pay_cents, hourly_pay_cents, ot_pay_cents, commission_cents, allowance_cents, bonus_cents, deduction_cents, gross_pay_cents, employee_cpf_cents, employer_cpf_cents, sdl_cents, foreign_worker_levy_cents, net_pay_cents, company_cost_cents, quota_generated_units_bps, quota_consumed_units_bps, quota_credit_cents, quota_consumption_cost_cents, actual_staff_cost_cents, attendance_summary_json, commission_summary_json, statutory_calc_json, boss_cost_snapshot_json, status`。net = `max(0, gross - employee_cpf)`; company = `gross + employer_cpf + sdl + levy`。
- `payroll_adjustments`(写): `id, staff_id, payroll_run_id, adjustment_type, amount_cents, cpf_applicable, sdl_applicable, reason, status, requested_by, approved_by, approved_at`。(推断)cpf_applicable/sdl_applicable 标记意在影响 CPF/SDL 计基, 但当前 `buildPayrollItems` 未读取 adjustments 参与统算, 仅作记录。
- `payroll_rule_versions`(读写): `id, rule_type('staff_cost' 等), rules_json, effective_from, effective_to`。`resolveStaffCostRule` 按 id 或最新生效版本读 `rules_json` 解析统筹成本参数; CPF/SDL 计算未真正读版本, 仅在 cpf/sdl_calculations 里写死引用 `rule_version_id='manual_current_cpf'` / `'manual_current_sdl'`(seed/占位, routes.ts:2666/2682)。
- `cpf_calculations`(写): `id, payroll_item_id, staff_id, rule_version_id='manual_current_cpf', cpf_status, age_band, ordinary_wage_cents(=min(basic,740000)), additional_wage_cents(=comm), total_wage_cents, total_cpf_cents, employee_cpf_cents, employer_cpf_cents, rounding_json`。
- `sdl_calculations`(写): `id, payroll_item_id, staff_id, rule_version_id='manual_current_sdl', wage_cents(=gross), raw_sdl_cents, payable_sdl_cents`。
- `levy_calculations`(只读): 在 `GET /api/payroll/runs/:id`(routes.ts:2475)被查询, 但 `buildPayrollItems` 全程不写入该表(levy 仅写进 `payroll_items.foreign_worker_levy_cents` 与 `statutory_calc_json`)。这是一处明细缺口: run 详情该数组当前恒为空。
- 事务边界: payroll 写入(insertRow payroll_items/cpf_calculations/sdl_calculations + 末尾 UPDATE payroll_runs)是逐条 prepare().run(), 非单一 `DB.batch`, 多店多人重建非原子; 退款/作废对 commission_entries 的状态变更在 void 分支随 `DB.batch` 原子, refund/close 为独立语句。幂等/唯一键: 新建用 `newId("payrun"/"payitem"/"cpfcalc"/"sdlcalc"/"payadj"/"com")` 生成主键, recalculate 先 `DELETE … WHERE status='draft'` 再重建避免重复(已 locked/paid 的 items 不删)。
- 提成命中规则的优先级(routes.ts:508): `ORDER BY CASE scope_type WHEN 'staff' THEN 1 WHEN 'store' THEN 2 ELSE 3 END LIMIT 1`, staff 级规则优先于 store 级优先于 group 级。

### 合规

- CPF: `calcCpf` 实现 OW 上限 S$7400(740000 cents)、OW(basic)/AW(commission)分账、年龄分档缴率、SPR 第1/2年减免, 写 `cpf_calculations`; 直接对应 CPF Act 法定缴款, 是核心合规面。注意缴率与上限为代码内硬编码(routes.ts:2877-2911), 非从 `payroll_rule_versions` 动态读取, rule_version_id 仅记 'manual_current_cpf' 占位。
- SDL: `calcSdl` 实现 0.25%、下限 S$2、上限 S$11.25 的 Skills Development Levy, 写 `sdl_calculations` 及 `payroll_items.sdl_cents`; 对应 SDL Act。
- 外劳 levy(Foreign Worker Levy): `calcLevy` 按 work pass 类型/技能等级计费(SP S$650, WP S$300/S$450), 写 `payroll_items.foreign_worker_levy_cents`; 对应 MOM 外劳征费。但 `levy_calculations` 明细表未落库(见储存), 审计追溯能力受限。
- IR8A/IR21: 本域计算 gross/CPF/commission/bonus/allowance 等口径是年度 IR8A 报税的数据源(推断), 但代码内无 IR8A/IR21 导出端点, 仅产生明细数据。
- GST: 本域不直接处理 GST(提成 base_amount 取 order_item net_cents, GST 在订单域计算), 无直接 GST 计税逻辑。
- PDPA: 涉及 staff_id/date_of_birth/work pass/薪资金额等敏感个人数据; 通过 `guard` 角色 + `scopeForStore`/`staffAllowed` 门店范围 + staff 角色 SELF_ONLY 限制访问, 防跨店/越权读取员工薪资(IDOR 修复)。
- 审计: commission.recalculate/approve、payroll.create_run/recalculate/adjust/approve/lock/mark_paid、commission.rule_change、settings.change 等动作均调 `audit()` 写 `audit_logs`(含 actor/role/ip/old_json/new_json/reason/request_id), 满足薪资变更留痕要求; adjustments 强制 `reason` 必填。

---

## 9. 报表与合规

> 代码依据:`/mnt/d/claude-code-cli/wsl/projects/salon-os/api/src/lean/routes.ts`。合规报表 L689-711,客户门户 L714-760,compat/staff 报表桩 L764-793,`registerReportsSettings` L2935-3120,`reportRevenue` L3122-3144,`audit()` 写入器 L387-420,`listTable()` L537-540。表 DDL 见 `api/db/migrations/0008_lean_os_schema.sql`。

### 功能清单

合规三表(L689-711):
- `GET /api/reports/cpf` — 按 entity + 月(`substr(period_start,1,7)`)聚合 CPF:员工/雇主缴款、SDL、外劳税(FWL)、应缴合计、headcount;字段 `status` 固定 `"draft"`、`submittedAt/receiptNo` 固定 null(尚未对接 IRAS 提交)。
- `GET /api/reports/ir8a` — 按 entity + 年(`substr(period_start,1,4)`)聚合年度 gross 与 CPF 合计、headcount;`aisStatus` 固定 `"pending"`(AIS 自动提交占位)。
- `GET /api/reports/gst` — GST-F5:按 entity + 季度(SQL CASE 把 `business_date` 切成 2025-Q2…2026-Q1)聚合 `taxable_amount_cents`(gross)与 `gst_cents`(output tax);`gstInputCents` 恒为 0,`netGstCents = gstOutputCents`(无进项抵扣);按 `entity.gst_registered` 输出 `isRegistered` 布尔。

经营报表(L2936-2948, L3122-3144):
- `GET /api/reports/daily` → `reportRevenue(c, "daily")` — 按 `business_date` + `store_id` 聚合订单数、gross、折扣、total、GST、已收款。
- `GET /api/reports/revenue` → `reportRevenue(c, "revenue")` — 同一聚合,仅 `report` 标签不同。
- `GET /api/reports/payroll` — 取最近 500 条 `payroll_items` JOIN `staff.preferred_name`,按 `created_at DESC`。

审计(L2949-2953):
- `GET /api/audit` — 返回 `audit_logs`(`listTable`,按 `occurred_at DESC`,limit ≤500)。

桩/空 shape(L764-793)——返回合法空结构以消除 404,无真实聚合:
- `GET /api/reports/staff/performance`、`GET /api/reports/staff/commission`、`GET /api/reports/staff/attendance` — 各回 `{from,to,store_id,rows:[]}`(rows 恒空)。
- `GET /api/coupons`、`GET /api/gifts`、`GET /api/discount-approvals` — 各回 `{total:0, items:[]}`。

导出契约桩(L3102-3119)——10 个 export 端点用循环统一注册,**均返回 `{ok:true, export_url:null, message:"...file generation is next step."}`,不生成文件、不落 `report_exports`**:`/api/orders/export`、`/api/staff/export`、`/api/attendance/export`、`/api/commission/export`、`/api/payroll/runs/:id/export-bank`、`/api/payroll/runs/:id/export-cpf-sdl`、`/api/reports/daily/export`、`/api/reports/revenue/export`、`/api/reports/payroll/export`、`/api/audit/export`。

### 权限

`guard(c, [roles])` 角色门控(无 storeAllowed 的端点即全租户可见):

- `/api/reports/cpf`、`/api/reports/ir8a`、`/api/reports/gst`:`["owner","area_manager","payroll_admin","accountant"]`,无 storeAllowed/scope(全 entity 聚合)。
- `/api/reports/daily`、`/api/reports/revenue`(`reportRevenue`,L3123):`["owner","area_manager","store_manager","accountant"]`,**有 store scope** — `scopeForStore(user, requestedStoreId(c))` + `storeScopeSql(scope, "o.store_id")`,store_manager 按可见门店收窄。
- `/api/reports/payroll`:`["owner","payroll_admin","accountant"]`,无 store scope。
- `/api/audit`:`["owner","accountant","payroll_admin"]`,无 scope。
- `/api/reports/staff/{performance,commission,attendance}`:`["owner","area_manager","store_manager","payroll_admin","accountant"]`,仅 guard,无真实 scope(rows 恒空)。
- `/api/coupons`、`/api/gifts`、`/api/discount-approvals`:`guard(c, ALL_ROLES)`(全角色,空数据)。
- 10 个 export 桩(L3115):`["owner","area_manager","store_manager","payroll_admin","accountant"]`,无 scope。

无 SELF_ONLY 限制。客户门户(`customer` 角色)在本域**无任何报表/合规端点**:`/api/customer/{login,me,logout}`(L714-760)只读自身余额/预约/最近订单,通过 `salon_customer_session` cookie + `verifyJwt` 校验 `role==="customer"`,与 `guard` 体系隔离,看不到任何报表。

### 链路

合规报表(web 后台触发):
- `web /reports/cpf 页 → GET /api/reports/cpf → 读 payroll_runs JOIN entities LEFT JOIN payroll_items → JSON`(无外部调用)。
- `web /reports/ir8a 页 → GET /api/reports/ir8a → 读 payroll_runs/entities/payroll_items → JSON`。
- `web → GET /api/reports/gst → 读 entities JOIN stores JOIN orders(status!='voided', business_date∈[2025-04-01,2026-03-31]) → 按 gst_registered 输出 → JSON`。
- 注意(推断/已核实):`web /reports/gst` 的 `gst-client.tsx` 当前用本地 fixtures(`GST_OUTPUT_ROWS`,`@/lib/fixtures/reports/compliance`)、`useSWR` 的 fetch 直接 `return GST_OUTPUT_ROWS`,**并未调用 `/api/reports/gst`**;后端真实端点已就绪但前端尚未接线。同理 web 的 `pnl/rfm/store-pnl` 报表页在 lean API 无对应端点,数据来自前端 fixtures 或其它途径(推断)。

经营报表:
- `web /reports/revenue(及 daily) → GET /api/reports/revenue|daily → reportRevenue → 读 orders(status!='voided', store scope) GROUP BY business_date,store_id → JSON`。
- `web /reports/staff/payroll → GET /api/reports/payroll → 读 payroll_items JOIN staff → JSON`。

审计:
- `web /reports/audit 页 → GET /api/audit → 读 audit_logs ORDER BY occurred_at DESC → JSON`。
- 写侧:其它域的写操作经 `audit(c, {...})`(L387)`INSERT INTO audit_logs`,本域 export/报表读端点本身不写审计。

外部依赖:本域所有端点均为 D1 读(`all`/`first`/`listTable`),**不调 PSP、不调打印代理(19911)、不调 IRAS/CPF 网关**;export 端点连文件生成都未实现(`export_url:null`)。

### 储存

- `audit_logs`(读 `/api/audit`;写由 `audit()` helper)— 关键字段:`occurred_at`、`actor_user_id`、`actor_role`、`actor_ip`(取 `cf-connecting-ip`/`x-forwarded-for`)、`action`、`subject_type`、`subject_id`、`entity_id`、`store_id`、`old_json`、`new_json`、`reason`、`request_id`;`id` 为 `INTEGER PRIMARY KEY AUTOINCREMENT`。单行 `INSERT`(非 batch),无幂等键。
- `report_exports`(DDL 在 0008 migration)— 字段:`id` PK、`report_type`、`entity_id`、`store_id`、`period_start`、`period_end`、`filters_json`、`file_key`(NOT NULL)、`created_by`、`created_at`。**lean routes.ts 全文未写入此表**(export 端点是桩);该表为预留(推断:导出文件落库的目标表)。
- `payroll_runs` / `payroll_items`(读)— CPF/IR8A 聚合源:`payroll_items` 读 `employee_cpf_cents`、`employer_cpf_cents`、`sdl_cents`、`foreign_worker_levy_cents`、`gross_pay_cents`、`staff_id`;`payroll_runs` 读 `entity_id`、`period_start`。`/api/reports/payroll` 还读 `pi.*` + `staff.preferred_name`。
- `entities`(读)— `id`、`legal_name`、`gst_registered`(GST 门控关键列,CHECK IN (0,1))。
- `stores`(读)— `id`、`entity_id`(GST 报表 JOIN)。
- `orders`(读)— GST/revenue 聚合源:`taxable_amount_cents`、`gst_cents`、`subtotal_cents`、`item_discount_cents`、`order_discount_cents`、`total_cents`、`paid_cents`、`business_date`、`store_id`、`status`(过滤 `!='voided'`)。
- `staff`(读)— `/api/reports/payroll` 取 `preferred_name`。

事务边界:本域全部为只读 `SELECT` 聚合,无 `DB.batch`;唯一的写是审计 helper 的单条 `INSERT`,无事务包裹、无唯一键/幂等。

### 合规

- **GST(GST-F5)**:`/api/reports/gst` 真实聚合 output tax(`gst_cents`)与应税额(`taxable_amount_cents`),按季度切分;按 `entity.gst_registered=1` 才视为已注册(前端对未注册 entity 输出 `—`)。进项税(input)未建模,`netGst=output`。报表只读,**未对接 IRAS 电子提交**。
- **CPF**:`/api/reports/cpf` 聚合员工+雇主 CPF、headcount;`status` 恒 `draft`、无 receipt,**未对接 CPF Board 提交/回执**。
- **SDL**:作为 `sdl_cents` 在 CPF 报表内汇总(`sdlCents` 字段),并计入 `totalPayableCents`。
- **FWL(外劳税)**:`foreign_worker_levy_cents` 在 CPF 报表汇总(`fwlCents`),计入应缴合计。
- **IR8A**:`/api/reports/ir8a` 聚合年度 gross + CPF;`aisStatus` 恒 `pending`,**未对接 IRAS AIS 自动提交**。
- **审计(可追溯性)**:`audit_logs` 记录 actor/IP/action/subject/old_json/new_json/reason,支撑合规追溯;查询权限限 owner/accountant/payroll_admin。
- **PDPA(客户数据)**:本域报表聚合的是金额/计数,不直接吐露客户 PII;客户门户(`/api/customer/*`)仅返回登录客户自身数据(余额、最近预约/订单),JWT `sub` 绑定,跨客户隔离 —— 对 PDPA 友好。但 GST/revenue 报表对 store_manager 仅 daily/revenue 有 store scope 收窄,CPF/IR8A/GST/audit 对 area_manager/accountant 等是全 entity 可见(设计如此)。
- 风险提示(已核实,非编造):export 全部未落地、`report_exports` 未写入、GST 前端走 fixtures 未接真端点 —— 合规报表的「导出留痕 / 前端展示真实数」链路尚不完整。

---

## 10. 设置与主数据

> 范围: routes.ts 中 `registerReportsSettings`(2935-3120 行)里的 `/api/settings/*`、`/api/users*`、`/api/catalog*` 端点, 以及共享辅助函数 `simpleList`(3146)、`createOrUpdateSimple`(3152)、`listTable`(537)、`currentGstRate`(434);web 端 `[locale]/(web)/settings/*` 20 个页面。
> 关键事实: **web 设置页绝大多数渲染 `@/lib/fixtures/settings` 等本地 FIXTURES 假数据, 不连后端**。后端真正存在的主数据 CRUD 只有下方「功能清单」所列端点;`gst / cpf / discount-tiers / price-strategy / opening-hours(写) / card-types / brands / departments / staff-costs / cost-guard / thresholds` 等页面**没有对应后端 CRUD 端点**(推断: 尚未接线)。

### 功能清单

逐端点(均定义在 `registerReportsSettings`):

- **GET `/api/settings/stores`** (2955): 一次返回门店主数据全集 — `entities` / `stores` / `store_opening_hours` / `store_holidays` 四张表。
- **POST `/api/settings/stores`** (2966): 新建门店, 经 `createOrUpdateSimple(c, "stores", "settings.change", "store", ["owner"])`。
- **PATCH `/api/settings/stores/:id`** (2967): 更新门店, 同上但传入 `:id`(走 patch 分支)。
- **GET `/api/users`** (2969): 列出用户(显式 SELECT 白名单字段, 不含 `password_hash`)。
- **POST `/api/users`** (2974): 创建用户 — 写 `users`, 按 `roles[]` 逐条写 `user_roles`(scope_type 固定 `group`), 生成临时密码并 hash, 返回明文临时密码 + `must_change_password`。
- **PATCH `/api/users/:id`** (3024): 更新用户基本字段;**显式拒绝**改 `password / password_hash / password_changed_at / session_version / failed_login_count / locked_until`(422 PASSWORD_FIELDS_FORBIDDEN);status 仅允许 `active/locked/disabled`;改 status 时 `session_version+1`(踢登录)。
- **POST `/api/users/:id/reset-password`** (3059): 重置密码 — 直接 UPDATE 写新 hash、清失败计数/锁定、`session_version+1`, 返回临时密码。
- **GET `/api/catalog`** (3083): 返回服务目录 — `service_categories` / `services` / `products`。
- **POST `/api/catalog/services`** (3093): 新建/更新服务, `createOrUpdateSimple(... "service", ["owner","area_manager"])`。
- **POST `/api/catalog/products`** (3094): 新建/更新产品, 同上。
- **GET `/api/settings/commission-rules`** (3095): `simpleList(c, "commission_rules", [...])`。
- **POST `/api/settings/commission-rules`** (3096): 新建/更新提成规则, action=`commission.rule_change`。
- **GET `/api/settings/payroll-rules`** (3097): `simpleList(c, "payroll_rule_versions", [...])`。
- **POST `/api/settings/payroll-rules`** (3098): 新建/更新薪资规则版本。
- **GET `/api/settings/payment-methods`** (3099): `simpleList(c, "payment_methods", [...])`。
- **POST `/api/settings/payment-methods`** (3100): 新建/更新支付方式。
- **GET `/api/audit`** (2949): 列审计日志(`audit_logs` 按 occurred_at DESC), 与设置同域。

辅助/防注入:
- `createOrUpdateSimple`(3152): 通用写入器。取 `pragma_table_info('${table}')` 得列名集合做**列白名单**(3165-3166), body 里不在白名单的 key 一律丢弃(`if (!allowedCols.has(key)) continue;`), 防止任意列注入;`id` 由 `:id` 或 body.id 或 `newId(subjectType)` 决定;有 id 走 `patchRow`(删掉 id/created_at), 无 id 走 `insertRow`;写后 `audit(...)`。注意: 表名 `${table}` 是**代码内硬编码常量**(非用户输入)拼进 SQL, 列名经白名单, 值经 `bindValue` + 占位符。
- `simpleList`(3146)/`listTable`(537): 通用列表, `SELECT * FROM ${table} ORDER BY ... LIMIT ?`(limit ≤500), 表名同样为硬编码常量。
- `currentGstRate`(434): 从 `settings` 表读 `key='gst_rate_bps' AND scope_type='global'` 的 `value_json`, 缺省 900(被下单/GST 计算引用, 见 1304)。GST 费率是**读取 settings 表**, 无设置域的写入端点。

web 设置页(20 个目录):
- 接**真 API**: `users/`(`UsersClient` → TanStack Query `use-users.ts`, 打 `/api/users` CRUD)。
- 渲染 **FIXTURES 假数据**(不连后端): `stores`(STORE_FIXTURES)、`entities`(ENTITY_FIXTURES)、`gst`(GST_HISTORY)、`cpf`(CPF_SETTINGS/SDL/FWL 纯展示)、`payment-methods`(PAYMENT_METHOD_FIXTURES)、`opening-hours`(DEFAULT_WEEKLY_HOURS)、`price-strategy`、`discount-tiers`、`payroll`(SYS_SETTINGS.payroll_cycle_day)、`cost-guard`、`staff-costs`、`brands`、`departments`、`thresholds`。
- 纯占位/跳转页: `card-types`(提示去 `/schemes` 管理, 无 CRUD)、`roles`(PlaceholderPage「Wave D」, RBAC 角色编辑器未做)、`rates`(PlaceholderPage「Wave D」, 无后端)。
- 只写 `localStorage`: `thresholds`(财务阈值, 页内提示「已写入 localStorage·刷新后保留」)、`role-switcher`(写 `salon-os.session` + cookie)。
- POS 设备/收银硬件设置: 按任务描述存浏览器 `localStorage`(推断: 与本地打印代理端口 19911 相关的设备配置);代码中 `components/cashier/receipt-preview.tsx` 属收银硬件链路;**未发现独立的 POS 设备设置后端端点**。

### 权限

guard 角色(端点级):
- `GET /api/settings/stores`: `["owner","area_manager","accountant"]`(2956)。
- `POST/PATCH /api/settings/stores`: `["owner"]`(2966-2967)。
- `GET /api/users`、`POST /api/users`、`PATCH /api/users/:id`、`POST /api/users/:id/reset-password`: 全部 `["owner"]`(2970/2975/3025/3060)。
- `GET /api/catalog`: `["owner","area_manager","store_manager","cashier"]`(3084) — 收银端要读服务目录, 故放宽。
- `POST /api/catalog/services`、`POST /api/catalog/products`: `["owner","area_manager"]`(3093-3094)。
- `GET/POST /api/settings/commission-rules`: GET `["owner","payroll_admin","accountant"]`;POST `["owner","payroll_admin"]`(3095-3096)。
- `GET/POST /api/settings/payroll-rules`: GET `["owner","payroll_admin","accountant"]`;POST `["owner","payroll_admin"]`(3097-3098)。
- `GET/POST /api/settings/payment-methods`: 两者均 `["owner","accountant"]`(3099-3100)。
- `GET /api/audit`: `["owner","accountant","payroll_admin"]`(2950)。

scope 限制:
- 本域端点**均无 `storeAllowed/storeScopeSql/SELF_ONLY`**;主数据是全租户级, 仅靠角色 guard。`stores` 写入虽是门店数据但不做 store-scope(只有 owner 能写)。(对比: 同文件 `reportRevenue` 才用 `scopeForStore`/`storeScopeSql`。)

客户门户(customer 角色): 设置与主数据**对客户门户完全不可见** — 上述端点 guard 列表均不含 `customer`, 客户拿不到任何设置/主数据端点。

web 层门禁: `settings/layout.tsx` 用 `<PermissionGuard required="settings.view">` 整体隐藏设置外壳;子页另有更细的 key(注释提到 `settings.users`/`settings.entities`)。

### 链路

读取(展示):
- `owner 等 web 设置页 → GET /api/settings/stores → 读 entities/stores/store_opening_hours/store_holidays`(`stores` 页实际渲染 FIXTURES, 推断: 后端 GET 在用或待接)。
- `owner web 用户页(UsersClient/use-users.ts) → GET /api/users → 读 users`(真实接线)。
- `收银/管理端 → GET /api/catalog → 读 service_categories/services/products`(收银选服务/产品)。
- `owner/payroll_admin/accountant → GET /api/settings/{commission-rules|payroll-rules|payment-methods} → 读对应表`。
- `下单链路 → currentGstRate → 读 settings(key=gst_rate_bps) → 决定 GST`(1304, 非设置页发起, 由订单计算引用)。

写入(主数据维护):
- `owner web → POST/PATCH /api/settings/stores → createOrUpdateSimple → insertRow/patchRow stores → audit(settings.change)`。
- `owner web 用户页 → POST /api/users → insertRow users + 逐条 insertRow user_roles → audit(auth.role_changed) → 返回临时密码`。
- `owner web → PATCH /api/users/:id → patchRow users(改 status 则 bump session_version) → audit(auth.user_updated)`。
- `owner web → POST /api/users/:id/reset-password → UPDATE users(新 hash + session_version+1) → audit(auth.password_reset) → 返回临时密码`。
- `owner/area_manager → POST /api/catalog/{services|products} → createOrUpdateSimple → services/products → audit(settings.change)`。
- `owner/payroll_admin → POST /api/settings/{commission-rules|payroll-rules} → 写 commission_rules/payroll_rule_versions → audit`。
- `owner/accountant → POST /api/settings/payment-methods → 写 payment_methods → audit(settings.change)`。

外部依赖: 本域**不调 PSP, 不调打印机** — 纯 D1 读写。POS 设备/打印参数走浏览器 `localStorage`, 与本地打印代理(端口 19911)的对接属收银域, 不经设置端点。

web↔API 不一致(实测发现):
- web `hooks/use-users.ts` 调 `POST /api/users/:id/deactivate` 与 `/reactivate`(204-223 行), 但后端**只有** `PATCH /api/users/:id`(改 status)与 `/reset-password`, **无 deactivate/reactivate 路由** → 这两个停用/启用按钮会 404(推断: 应改走 PATCH status)。
- 多数设置页(gst/cpf/opening-hours 写/price-strategy/discount-tiers/payroll/cost-guard/thresholds/brands/departments/staff-costs)渲染 FIXTURES, 后端无对应 CRUD → 这些页面目前只读展示或仅本地 localStorage, 改动不落库。

### 储存

涉及表与关键操作(读 R / 写 W):

- `entities`(R, via GET stores): legal_name、gst_registered、uen(推断)等。
- `stores`(R/W): display_name、entity_id;写经 createOrUpdateSimple, 列白名单 = `pragma_table_info('stores')`。
- `store_opening_hours`(R): store_id、weekday(GET stores 返回, 无写端点)。
- `store_holidays`(R): holiday_date(GET stores 返回, 无写端点)。
- `users`(R/W): id、login_name、display_name、phone_e164、email、status、staff_id、last_login_at、`password_hash`(从不返回)、password_changed_at、session_version、failed_login_count、locked_until、created_at、updated_at。
- `user_roles`(W): id、user_id、role(经 `normalizeRole`)、scope_type(固定 `group`)、granted_by、时间戳。
- `service_categories`(R)、`services`(R/W)、`products`(R/W): 经 createOrUpdateSimple 列白名单写入。
- `commission_rules`(R/W)、`payroll_rule_versions`(R/W)、`payment_methods`(R/W): 同 createOrUpdateSimple 通道。
- `settings`(R): key/scope_type/value_json — `gst_rate_bps`(global)被读取;本域无写入端点(推断: gst 费率改动尚未接线)。
- `audit_logs`(R/W): 所有写操作均 `audit(...)` 落一条;GET /api/audit 读取。

事务边界(DB.batch): 本域写入**未见 `c.env.DB.batch([...])` 原子事务** — `POST /api/users` 的「写 users + 多条 user_roles + audit」是逐条 `insertRow` 串行执行(3001-3012), 非原子(推断风险: 中途失败会留半截角色)。钱/卡类原子 batch 在订单/支付域, 设置域不涉及资金写入。`createOrUpdateSimple` 为单表单行写 + 一条 audit, 串行。

唯一键/幂等:
- `createOrUpdateSimple` 幂等性靠 `id`: 带 `:id`(PATCH)走 patch 分支即幂等更新;不带 id 走 insert(每次 newId, **非幂等**, 重复 POST 会建多行)。
- `POST /api/users` 每次 `newId("usr")`, 无 login_name 唯一性预检(推断: 唯一约束若有则由 DB schema 兜, 代码层未查重)。
- 列白名单(allowedCols)是注入防线而非幂等键。

### 合规

- **GST**: GST 费率存 `settings.gst_rate_bps`(global), 由 `currentGstRate` 读取并参与下单税额计算;门店 `entities.gst_registered` 决定是否计税(1279/1304)。设置域提供读, **无费率写入端点**(web gst 页为 FIXTURES 展示)。GST 报表在报表域(709 行 entities×orders 季度汇总), 非本域。
- **CPF / SDL / IR8A**: 设置域 web 有 `cpf` 页(纯展示 CPF/SDL/FWL FIXTURES, 无后端写)、`payroll-rules` 端点(写 `payroll_rule_versions`)。实际 CPF/SDL 计算与落库在薪资域(`calcCpf`/`calcSdl`、`cpf_calculations`、payroll_items.employer_cpf_cents/sdl_cents, 2580-2714);IR8A 年度汇总在报表域(699 行)。本域只管「薪资规则版本/提成规则」主数据, 规则变更经 audit 留痕, 对 CPF/IR8A 间接相关。
- **PDPA(客户数据)**: 本域**不直接碰客户 PII** — 用户管理是员工/后台账号(`users`/`user_roles`), 客户数据在客户域。`users` 端点显式排除 `password_hash` 出参、禁止经 PATCH 改密码字段, 属凭证安全面。
- **审计**: 强相关 — 每个写端点都 `audit(...)` 落 `audit_logs`, action 含 `settings.change`、`commission.rule_change`、`auth.role_changed`、`auth.user_updated`、`auth.password_reset`;`GET /api/audit` 供 owner/accountant/payroll_admin 查阅。主数据/规则/账号变更全程可追溯。

---

## 11. POS 硬件外壳(打印 / 钱箱)

> 范围:`/mnt/d/claude-code-cli/wsl/projects/salon-os/pos-agent/`。这是一个**独立于 Hono API / D1 的本地进程**,跑在门店收银电脑上(默认监听 `127.0.0.1:19911`)。浏览器/Web 收银台在沙箱里碰不到 USB/串口/网口打印机和钱箱,于是把"打印小票 / 开钱箱"作为 HTTP 命令发给本代理,由代理用本地权限驱动真硬件。零 npm 依赖(纯 Node ≥18,`package.json:14-16`),`bun --compile` 打成四平台单文件。
>
> **核查结论(重要):** 任务简报提到的 Web 侧抽象 `web/src/lib/pos/device.ts`(`printReceipt` 先试代理再回退 `window.print`、`openCashDrawer`)以及收银台开钱箱按钮 / 现金自动开钱箱,**在本仓库里不存在**——`grep -rn '19911|/drawer/open|printReceipt|openCashDrawer'` 在整个 salon-os 树(排除 `node_modules`/`.next`/`pos-agent` 自身)**零命中**,且 `web/src/lib/pos/` 路径不存在。即:本仓库只含**代理服务端本身**,Web 侧调用方与运行版均在 leonardpc 自托管环境**(运行版在 leonardpc)**,此章只能记录代理端的真实代码。

### 功能清单

逐个端点(全部定义在 `pos-agent/server.mjs` 单文件 HTTP server,`server.mjs:153-220`):

- **`GET /status`** — 健康探针 + 当前配置回显。返回 `{ok, service:'salon-pos-agent', version:'0.1.0', platform, hostname, driver, printer, authRequired}`(`server.mjs:162-173`)。`printer` 字段在 network 驱动下是 `host:port`,否则是打印机名或驱动名。**此端点在鉴权检查之前**(`authed()` 守卫在 `server.mjs:175`,位于 `/status` 之后),故即使设了 token,`/status` 也免鉴权。
- **`POST /print`** — 打印小票。body 三选一(`server.mjs:177-198`):①`{escpos:[..]}` 直传原始字节数组;②`{receipt:{...}}` 结构化收据,交 `buildReceipt()` 生成字节 + 文本;③`{text:"..."}` 纯文本,代理自行包 `ESC @` 初始化 + 文末追加 3 换行 + `GS V 66 0` 切纸(`server.mjs:189`)。三者皆无则返回 `422 NO_PRINT_PAYLOAD`。成功返回 `{ok, job, preview}`(preview 为人类可读文本)。
- **`POST /drawer/open`** — 单独踢钱箱(不打票)。下发 `drawerKickBytes()`=`ESC @` + `ESC p 0 25 250`(`escpos.mjs:149-151`),mock 驱动落文本 `[DRAWER KICK]`(`server.mjs:200-207`)。
- **`GET /jobs`** — 列最近 20 条打印任务的文本渲染(`server.mjs:209-217`)。读 `JOBS_DIR` 下 `*.txt`,排序取末 20,返回 `{ok, jobs:[{id,text}]}`。**仅 mock 驱动会写这些文件**(network/system 驱动不落 `.txt`,故 `/jobs` 在真机驱动下通常为空)。

ESC/POS 构建能力(`escpos.mjs`,纯函数零依赖):
- `buildReceipt(receipt)`(`escpos.mjs:81-147`):把结构化 `receipt` → `{escpos:number[], text}`。`receipt` 字段:`store{name,address,phone,uen}`、`orderNo`、`datetime`、`items[{name,qty,amountCents}]`、`subtotalCents`、`gstCents`、`gstRate`、`totalCents`、`payments[{method,amountCents}]`、`footer`、`paperWidth(58|80)`、`openDrawer(bool)`(字段定义见 `escpos.mjs:76-80`)。
- 排版细节:`paperWidth===58`→32 字符宽,否则 48 宽(`escpos.mjs:82`);`charWidth()` 把码点 `> 0x2e7f` 的字符算 2 宽(中文双宽近似,`escpos.mjs:40-44`);`lineLR()` 名称左 / 金额右两端对齐(`escpos.mjs:52-57`);`money(cents)`=`$` + 分/100 保留两位(`escpos.mjs:71-73`)。
- 原子 ESC/POS 命令(`escpos.mjs:11-26`):`init` `ESC @`;`alignLeft/Center/Right` `ESC a 0/1/2`;`boldOn/Off` `ESC E 1/0`;`doubleOn/Off` `GS ! 0x11`/`0x00`(倍宽倍高,用于门店名抬头);`feed(n)` `ESC d n`;`cut` `GS V 66 0`(部分切纸);`drawerKick` `ESC p 0 25 250`(**钱箱踢钮,pin 0 脉冲,字节 `1b 70 00 19 fa`**);`codepageGB` `ESC t 0xff`(GB18030 中文 codepage,真机打印中文前设,mock 忽略)。`openDrawer:true` 时小票末尾在切纸前插入 `drawerKick`(`escpos.mjs:143`,现金小票常配开钱箱)。

### 权限

**此域不走 salon-os 的 `guard(c,[roles])` / `storeAllowed` / `SELF_ONLY` 体系**——那套权限属于 Hono API(JWT `lean_role`),而 POS 代理是一个完全独立的本地进程,有自己的鉴权模型:

- **进程权限边界:** 普通用户进程(非 root)。systemd 用 `--user` 服务(`salon-pos-agent.service` 缺 `[Service] User=`,且 README `:55` 明确"systemd `--user` 服务");macOS 走 LaunchAgent(用户级,`com.salonos.posagent.plist`);Windows 走计划任务 `-AtLogOn` + 用户级环境变量(`install-windows.ps1`)。即代理只拿当前登录用户的本地权限,不提权。
- **绑定地址:** `server.listen(cfg.port, '127.0.0.1', ...)`(`server.mjs:222`)——**只绑回环**,局域网其他机器无法直接访问。
- **CORS 白名单:** `cors()`(`server.mjs:123-128`)只对 `cfg.origins` 内的 `Origin` 回 `Access-Control-Allow-Origin`。默认 `http://localhost:3100,http://127.0.0.1:3100`(`server.mjs:76`);配置样例额外加 `https://app.salonosg.com`(`pos-agent.json.example`)。
- **可选 Bearer token:** `authed()`(`server.mjs:133-137`)——若 `POS_AGENT_TOKEN` 非空,则除 `/status` 外所有端点要求 `Authorization: Bearer <token>`,否则 `401 UNAUTHORIZED`(`server.mjs:175`);token 为空时全部放行(默认无鉴权)。token 比对是普通字符串相等(非常量时间比较)。
- **无角色概念:** 代理不识别 owner/cashier/staff 等 `lean_role`;任何能通过 CORS + token 的调用方都能打印 / 开钱箱。开钱箱的角色级管控(谁能开)只能在 Web/收银台侧实现,**而那部分不在本仓库**(运行版在 leonardpc)。
- **客户门户(customer):** 无关。客户门户是 Web 端能力,不会、也不应直连本地收银机代理。

### 链路

代理本身不读写任何业务数据,链路止于本地硬件 / 文件:

- **打印小票(结构化):** `收银台/Web(leonardpc 运行版,本仓库无) → POST /print {receipt} → buildReceipt() 生成 ESC/POS+text → sendToDevice() → 打印机(network TCP 9100 / system CUPS lp / mock 落 jobs/*.bin+*.txt)`。若 `receipt.openDrawer:true`,字节流末尾带 `drawerKick`,**打票同时弹钱箱**。
- **直传字节:** `调用方 → POST /print {escpos:[..]} → sendToDevice() → 打印机`(跳过 buildReceipt,无 text 预览)。
- **纯文本:** `调用方 → POST /print {text} → 代理包 init+text+切纸 → sendToDevice() → 打印机`。
- **单独开钱箱:** `收银台开钱箱按钮(运行版在 leonardpc) → POST /drawer/open → drawerKickBytes() → sendToDevice() → 钱箱踢钮(经打印机 RJ11 口)`。
- **任务回看:** `调用方/运维 → GET /jobs → 读 JOBS_DIR/*.txt → 返回最近 20 条文本`(仅 mock 驱动有数据)。
- **健康检查:** `Web 探测代理是否在线 → GET /status → 回 driver/platform/authRequired`(对应任务简报里"`printReceipt` 先试代理不通回退 `window.print`"的探活逻辑,探活方代码在 leonardpc)。

**三驱动外部调用**(`sendToDevice()`,`server.mjs:87-120`,由 `POS_PRINTER_DRIVER` 选):
- `network`:`net.createConnection(host, port默认9100)` 写裸字节,5s 超时(`server.mjs:89-100`)。**唯一对外网络调用**——TCP 连门店内网热敏机,无 PSP、无云端。
- `system`:字节先写 `os.tmpdir()/salonpos_<ts>.bin`,再 `spawn`:Windows `cmd /c copy /b <tmp> <printerName|PRN>`;Linux/Mac `lp [-d name] -o raw <tmp>`,完成后 `unlinkSync` 删临时文件(`server.mjs:101-113`)。
- `mock`(默认):把字节 + 文本写 `JOBS_DIR/<ISO时间戳>.{bin,txt}`(`server.mjs:115-119`),无硬件可模拟核对。

**不触达任何 PSP / 支付链路**——代理只管打印与钱箱,`payments` 仅作为小票上的展示行(method+金额)被渲染,不发起任何支付。

### 储存

**不涉及 D1 / SQLite,也不涉及 salon-os 的 52 张表**。本域唯一持久化是本地文件系统的打印任务落盘(仅 mock 驱动):

- **`JOBS_DIR`** 解析顺序(`resolveDataDir()`,`server.mjs:40-56`):`POS_AGENT_DATA_DIR` → `<运行根>/jobs` → `~/.salon-pos-agent/jobs` → `os.tmpdir()/salon-pos-agent-jobs`,逐个 `mkdirSync` 试到第一个可写;`bun --compile` 后 `__dirname` 指向只读虚拟 fs(`$bunfs`/`~BUN`/`B:`),故回退到可执行文件同目录或用户/临时目录(`server.mjs:35-38`)。当前仓库 `jobs/` 为空。
- **落盘内容:** `<id>.bin`=原始 ESC/POS 字节;`<id>.txt`=人类可读渲染。`id` = ISO 时间戳把 `:` `.` 替成 `-`(`server.mjs:116`)。
- **事务边界 / 原子性 / 唯一键 / 幂等:** 无。没有 `DB.batch`,没有数据库事务,没有唯一约束;每次 `/print` 用当前时间戳生成新文件名(同一毫秒内连发理论上可覆盖,但无幂等键、无去重)。`/jobs` 只读末 20 个 `.txt`,旧文件不自动清理(无 GC)。
- **配置存储:** `pos-agent.json`(可选,`server.mjs:59-81`)字段 `port/token/driver/printerHost/printerPort/printerName/origins`,env 优先于文件优先于默认。token 以明文存配置文件(样例 `pos-agent.json.example` 中 `token:""`)。

### 合规

**无直接合规面**(对 GST/CPF/IR8A/SDL/PDPA/审计 均无强约束),但有几处与合规相关的**间接**接触点,需如实标注:

- **GST(展示而非计算):** 小票模板渲染 `GST`、`gstRate%`、`UEN` 行(`escpos.mjs:104-108`、`93`),但金额由调用方传入(`gstCents`/`gstRate`/`store.uen`),**代理不计算 GST、不知税率、不校验 UEN**——税务正确性由上游 API/收银台负责,本代理仅打印。
- **CPF / IR8A / SDL:** 完全无关,本域不碰薪酬 / 员工 / 政府申报。
- **PDPA(客户数据):** 小票可含客户相关字段(经 `items`/`payments` 等),mock 驱动会把含这些内容的 `.txt`/`.bin` **明文落盘到本地**(`JOBS_DIR`),且无加密、无自动清理、`/jobs` 可读回最近 20 条。若生产误用 mock 驱动,客户/订单信息会在收银机本地留痕——**这是潜在 PDPA 数据留存风险(推断)**,生产应使用 network/system 驱动以避免落盘。`/status` 在鉴权前暴露 `hostname`/`platform`/`driver`(信息泄露面较小但存在)。
- **审计:** 代理无审计日志写入(不写 D1 审计表);仅 `console.log` 启动行 + mock 驱动的 jobs 文件可作弱审计痕迹,**不构成正式审计链**。开钱箱(`/drawer/open`)动作本身**不留任何带操作人身份的记录**(代理无角色/用户概念),操作人级审计须由 Web/收银台侧承担,而该侧不在本仓库(运行版在 leonardpc)。

---

## 12. 数据层与存储

数据层定义在 `api/db/schema.sql`(1158 行, 52 张表), 文件头注明这是「target contract, not a production migration」(schema.sql:1-5); 线上实际由 `api/db/migrations/0008_lean_os_schema.sql`(lean 主结构)+ `0009_mrrj_sync.sql`(同步表)等迁移落地。`PRAGMA foreign_keys = ON;`(schema.sql:7)全程开启, 所有 `REFERENCES` 都强制校验——这也是 seed.lean.sql:99-105 必须预置 `payroll_rule_versions` 两行的原因(否则 payroll calc 因 `cpf_calculations.rule_version_id` FK 失败)。本地引导数据在 `api/db/seed.lean.sql`(owner/000000、`ent_main`、`store_hq`、`gst_rate_bps=900`、4 个 payment_methods、默认提成 `cr_default_30` 30%、默认储值卡 `mct_standard`)。

### 52 张表按域分组(每表: 用途 / 关键字段 / 主要 FK / 唯一键)

**组织(4)**
- `entities` — 法人实体。`uen`/`legal_name`/`entity_type`/`gst_registered`/`gst_number`/`cpf_submission_no`/`mom_account_ref`。无外向 FK。唯一: `uen UNIQUE`(schema.sql:15)。
- `stores` — 门店(12 店)。`code`/`display_name`/`service_category`/`postal_code`/`default_gst_mode`。FK→`entities(id)`。唯一: `code UNIQUE COLLATE NOCASE`(:33)。
- `store_opening_hours` — 营业时间。`weekday`/`open_time`/`close_time`/`effective_from`。FK→`stores`。唯一: `UNIQUE(store_id,weekday,effective_from)`(:67)。
- `store_holidays` — 假日例外。`holiday_date`/`is_closed`。FK→`stores`。唯一: `UNIQUE(store_id,holiday_date)`(:82)。

**员工/排班/考勤(9)**
- `staff` — 员工档案。`staff_no`/`preferred_name`/`residency_status`/`nric_fin_last4`/`bank_account_last4`/`primary_store_id`。FK→`stores(id)`。唯一: `staff_no UNIQUE`(:92)。
- `staff_store_assignments` — 多店派驻。FK→`staff`,`stores`。唯一: `UNIQUE(staff_id,store_id,effective_from)`(:125)。
- `staff_employment_terms` — 雇佣条款(薪资/CPF/SDL/levy 配置)。`pay_type`/`basic_salary_cents`/`hourly_rate_cents`/`ot_multiplier_bps`/`cpf_status`/`sdl_exempt`/`quota_*_units_bps`。FK→`staff`,`entities`,`payroll_rule_versions(id)`(`staff_cost_rule_id`)。
- `staff_work_passes` — 工作准证。`pass_type`(wp/sp/ep)/`levy_type`/`levy_skill_tier`/`expires_at`/`mom_status`。FK→`staff`。
- `staff_shifts` — 排班。`shift_date`/`start_at`/`end_at`/`status`。FK→`staff`,`stores`。
- `staff_time_blocks` — 时间块(请假/培训/手动锁)。FK→`staff`,`stores`。
- `attendance_logs` — 打卡原始事件。`event_type`(clock_in/out…)/`source`(mobile/web/admin/import)/`lat`/`lng`/`photo_key`/`voided_at`。FK→`staff`,`stores`。
- `attendance_days` — 按日聚合考勤(payroll 输入)。`worked_minutes`/`ot_minutes`/`status`(…locked)/`locked_by_payroll_run_id`/`calc_json`。FK→`staff`,`stores`,`staff_shifts`。唯一: `UNIQUE(staff_id,work_date)`(:256)。
- `leave_requests` — 请假审批。`leave_type`/`minutes`/`status`/`approved_by`。FK→`staff`,`stores`。

**客户/卡/目录(7)**
- `customers` — 客户。`legacy_id`/`display_name`/`phone_e164`/`marketing_consent`/`home_store_id`/`source`/`status`。FK→`stores(id)`。唯一: `legacy_id UNIQUE`(:366, ETL 回溯键)。
- `customer_notes` — 客户备注(含 allergy/private)。`note_type`/`visibility`(staff/manager/private)。FK→`customers`,`stores`,`users`。
- `service_categories` — 服务分类(自引用树)。FK→`service_categories(parent_id)`。
- `services` — 服务项目。`code`/`base_price_cents`/`gst_mode`/`commission_eligible`/`duration_minutes`。FK→`service_categories`。唯一: `code UNIQUE`(:411)。
- `products` — 零售商品。`sku`/`base_price_cents`/`cost_cents`/`track_stock`。唯一: `sku UNIQUE`(:431)。
- `member_card_types` — 卡类型模板。`card_kind`(stored_value/package/times_card)/`face_value_cents`/`bonus_value_cents`/`can_transfer`/`can_refund`。
- `member_cards` — 客户实卡(余额账户)。`card_no`/`balance_cents`/`bonus_balance_cents`/`total_topup_cents`/`total_spend_cents`/`status`。FK→`customers`,`member_card_types`,`stores`,`entities`。唯一: `card_no UNIQUE`(:470)。CHECK 强制各 `*_cents >= 0`。

**预约(4)**
- `resources` — 资源(房/椅/床/机)。FK→`stores`。
- `appointments` — 预约单。`start_at`/`end_at`/`status`/`source`/`completed_order_id`/`cancelled_by`。FK→`stores`,`customers`,`users`(created_by/cancelled_by)。
- `appointment_services` — 预约明细项(含 `service_name_snapshot` 快照)。FK→`appointments`,`services`,`staff`。
- `appointment_resources` — 预约占用资源时段。FK→`appointments`,`resources`。

**订单/支付(8)**
- `payment_methods` — 收款方式。`method_type`(cash/nets/paynow/credit_card/member_card/voucher…)/`fee_bps`/`settlement_delay_days`/`is_card_deduction`。FK→`entities`。
- `orders` — 订单主表。`order_no`/`legacy_id`/`business_date`/`status`/`subtotal_cents`/`gst_cents`/`total_cents`/`paid_cents`/`balance_due_cents`/`idempotency_key`(后加列, :1136)。FK→`entities`,`stores`,`customers`,`appointments`,`users`。唯一: `order_no UNIQUE`(:587)、`legacy_id UNIQUE`(:588)、`idx_orders_idemkey` 部分唯一索引 `ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL`(:1137)。
- `order_items` — 订单行。`line_no`/`item_type`(service/product/card_topup/card_sale/package/manual)/`net_cents`/`gst_cents`/`commission_eligible`/各 `*_snapshot`。FK→`orders`,`services`,`products`,`member_card_types`,`staff`。唯一: `UNIQUE(order_id,line_no)`(:644)。
- `payments` — 收款行。`payment_method_id`/`card_id`/`amount_cents`/`status`(posted/voided/refunded)。FK→`orders`,`stores`,`payment_methods`,`member_cards`,`users`。CHECK `amount_cents > 0`。
- `card_transactions` — 卡流水(余额变动账本)。`txn_type`(issue/topup/bonus/spend/refund/adjustment/expire/transfer)/`amount_cents`/`balance_after_cents`。FK→`member_cards`,`customers`,`stores`,`orders`,`payments`,`users`。
- `payment_settlement_items` — PSP 结算对账。`processor`/`gross_cents`/`fee_cents`/`net_settlement_cents`/`expected/actual_settlement_at`/`status`(expected/settled/mismatch/waived)。FK→`payments`,`payment_methods`。
- `customer_value_lots` — 储值/套餐批次(GST 递延核算)。`lot_type`/`net_received_cents`/`remaining_net_basis_cents`/`gst_treatment`(stored_value_defer_to_redemption 等)/`refund_basis`/`origin_gst_rate_bps`。FK→`member_cards`,`customers`,`orders`,`order_items`,`payments`,自引用`source_lot_id`。
- `customer_value_movements` — 储值批次变动。`movement_type`(issue/redeem/convert/refund/expire/adjust)/`net_basis_cents`/`balance_net_after_cents`。FK→`customer_value_lots`,`orders`,`order_items`,`refunds`,`users`。
- `refunds` — 退款单。`amount_cents`/`reason`/`status`/`approved_by`。FK→`orders`,`payments`,`stores`,`users`。

(注: 订单/支付域含 9 张表; payment_methods 计在此域。)

**提成/薪资(8)**
- `commission_rules` — 提成规则。`scope_type`/`rule_type`(percent/fixed/tiered)/`rate_bps`/`cap_cents`/`split_mode`/`effective_from`。FK→`services`,`products`。
- `payroll_rule_versions` — 法定规则版本(CPF/SDL/levy/gst…)。`rule_type`/`version`/`rules_json`/`source_url`。唯一: `UNIQUE(country,rule_type,version)`(:852)。被 `cpf/sdl/levy_calculations` 与 `staff_employment_terms.staff_cost_rule_id` 引用。
- `payroll_runs` — 薪资批次。`period_start/end`/`status`/`gross_cents`/`employee_cpf_cents`/`employer_cpf_cents`/`sdl_cents`/`foreign_worker_levy_cents`/`net_pay_cents`/`actual_staff_cost_cents`。FK→`entities`,`stores`,`users`。
- `commission_entries` — 单行提成。`order_item_id`/`base_amount_cents`/`commission_cents`/`status`(draft/approved/payrolled/voided)/`payroll_run_id`。FK→`orders`,`order_items`,`staff`,`stores`,`commission_rules`,`payroll_runs`。
- `payroll_items` — 员工工资条。各 `*_cents` 明细 + `statutory_calc_json`/`boss_cost_snapshot_json`。FK→`payroll_runs`,`staff`,`entities`,`stores`。唯一: `UNIQUE(payroll_run_id,staff_id)`(:954)。
- `payroll_adjustments` — 工资调整(allowance/bonus/deduction…)。`cpf_applicable`/`sdl_applicable`/`taxability`。FK→`staff`,`payroll_runs`,`users`。
- `cpf_calculations` — CPF 计算明细。`ordinary_wage_cents`/`additional_wage_cents`/`employee_cpf_cents`/`employer_cpf_cents`/`rounding_json`。FK→`payroll_items`,`staff`,`payroll_rule_versions`。
- `sdl_calculations` — SDL 计算。`wage_cents`/`raw_sdl_cents`/`payable_sdl_cents`。FK→`payroll_items`,`staff`,`payroll_rule_versions`。
- `levy_calculations` — 外劳 levy 计算。`pass_type`/`days_payable`/`payable_levy_cents`/`quota_snapshot_json`。FK→`payroll_items`,`staff`,`staff_work_passes`,`payroll_rule_versions`。

(注: 提成/薪资域共 9 张表, 含 commission_rules。)

**访问/审计/报表/设置(5)**
- `users` — 登录账号。`login_name`/`password_hash`/`session_version`/`failed_login_count`/`locked_until`/`staff_id`。FK→`staff`。唯一: `login_name UNIQUE`(:286)。
- `user_roles` — 角色授予。`role`(owner/area_manager/store_manager/cashier/staff/payroll_admin/accountant)/`scope_type`(group/entity/store)/`scope_id`。FK→`users`。唯一: `UNIQUE(user_id,role,scope_type,scope_id)`(:316)。
- `user_store_access` — 门店级能力位。`access_level`/`can_pos`/`can_run_payroll` 等。FK→`users`,`stores`。唯一: `UNIQUE(user_id,store_id)`(:333)。
- `audit_logs` — 审计流水(唯一用 `INTEGER PRIMARY KEY AUTOINCREMENT`)。`action`/`subject_type`/`subject_id`/`old_json`/`new_json`/`actor_ip`/`request_id`。FK→`users`,`entities`,`stores`。
- `report_exports` — 导出文件元数据。`report_type`/`file_key`/`filters_json`。FK→`entities`,`stores`,`users`。
- `settings` — 键值配置(复合主键 `(key,scope_type,scope_id)`, :1060)。`value_json`(如 `gst_rate_bps`)。FK→`users`。

(注: 该组 6 张表, 审计单独列。)

**同步(MRRJ live sync, 3)+ 在线支付意图(1)**
- `mrrj_sync_runs` — 一次同步运行记录。`mode`(scheduled/manual)/`status`/`dry_run`/`full_sync`/`target_date`/`endpoints_json`/各 `*_records` 计数/`error`。无外向 FK。
- `mrrj_sync_cursors` — 增量游标(复合主键 `(source,endpoint,source_store_id,cursor_key)`, :1107)。`cursor_value`/`last_run_id`/`last_success_at`。FK→`mrrj_sync_runs`。
- `mrrj_sync_items` — 单条源记录账本。`endpoint`/`source_id`/`checksum`/`target_table`/`target_id`/`status`/`action`(inserted/updated/unchanged/dry_run/failed)/`raw_json`。FK→`mrrj_sync_runs`。唯一: `UNIQUE(endpoint,source_store_id,source_id)`(:1129)——同源记录去重/幂等的核心键。
- `payment_intents` — 在线收款意图(PSP webhook 确认前的 pending, provider 无关; :1140)。`provider`/`method`/`amount_cents`/`external_ref`/`status`(pending/paid/failed/expired/canceled)/`checkout_url`/`qr_data`/`raw_json`。唯一: `UNIQUE(provider,external_ref)`(:1155)。注: `order_id`/`store_id` 为裸 TEXT, 未声明 `REFERENCES`(后加表, 推断为有意放宽)。

### 功能清单 — 逐个功能/端点

数据层本身无独立 CRUD 端点(表由各业务域读写)。本域承载的是「直接操纵存储与同步」的端点:
- `POST /api/orders` — 建单(写 `orders`+`order_items`+`commission_entries`; 支持 `idempotency_key`)。routes.ts:1273。
- `GET /api/orders` — 订单台账查询(可按 `order_no LIKE` 过滤)。routes.ts:1251。
- `GET /api/orders/:id` — 单据详情(聚合读 orders/order_items/payments/card_transactions/commission_entries/audit_logs)。routes.ts:1352。
- `PATCH /api/orders/:id` — 改单(仅 open 单, 改 customer/order_discount)。routes.ts:1371。
- `POST /api/orders/:id/payments` — 线下收款(写 `payments`; 卡支付额外扣 `member_cards`+记 `card_transactions`)。routes.ts:1389。
- `POST /api/orders/:id/close` — 结单(`orders.status`→closed/unpaid, 提成 approved, 触发 `creditCardsForClosedOrder`)。routes.ts:1434。
- `POST /api/orders/:id/refund` — 退款(写 `refunds`, 提成 voided, 卡退则记 `card_transactions`)。routes.ts:1454。
- `POST /api/orders/:id/void` — 作废(orders/payments/commission_entries 同批置 voided)。routes.ts:1497。
- `POST /api/orders/:id/checkout` — 建在线收款意图(写 `payment_intents` pending → 调 PSP adapter)。routes.ts:1789。
- `GET /api/orders/:id/intents` — 轮询某单意图状态。routes.ts:1854。
- `POST /api/webhooks/:provider` — PSP 回调(验签→`payment_intents`置 paid + 写 `payments` + recalc + 自动结单)。routes.ts:1870。
- `POST /api/cards/:id/adjust` — 储值卡余额调整(`member_cards`+`card_transactions`)。routes.ts:2050。
- `GET /api/admin/mrrj-sync/runs` — 查同步运行历史(读 `mrrj_sync_runs`)。index.ts:110。
- `GET /api/admin/mrrj-sync/items` — 查同步条目(读 `mrrj_sync_items`)。index.ts:117。
- `POST /api/admin/mrrj-sync/run` — 手动触发同步。index.ts:124。
- Cron `scheduled` — 每天 18:00 UTC(`crons = ["0 18 * * *"]`, wrangler.toml:53)跑 `runMrrjSync(date=yesterdaySgt, dryRun=false)`。index.ts:140。

### 权限

订单/卡相关端点走 `api/src/lean/routes.ts` 的 `guard(c, [roles])` + `storeAllowed(scope)`:
- `POST /api/orders`、`PATCH /api/orders/:id`、`/payments`、`/close`、`/checkout` — `["owner","area_manager","store_manager","cashier"]` + `storeAllowed(storeId)`(routes.ts:1278/1358/1378/1395/1795)。
- `GET /api/orders/:id` — 加 `accountant`、`staff` 可读, 同样 `storeAllowed`(routes.ts:1353/1358)。
- `/refund` — `["owner","area_manager","store_manager","accountant"]`(无 cashier)+ `storeAllowed`(routes.ts:1455)。
- `/void` — `["owner","area_manager","store_manager"]`(无 cashier/accountant)+ `storeAllowed`(routes.ts:1498)。
- `POST /api/cards/:id/adjust` — `["owner","area_manager","store_manager","accountant"]` + `storeAllowed(card.store_id)`(routes.ts:2051/2059)。
- `POST /api/webhooks/:provider` — **无登录态**, 不走 guard; 靠 adapter `verifyWebhook` 验签, 失败 401 INVALID_SIGNATURE(routes.ts:1870/1885)。actor 回退为发起 checkout 的收银员(`intent.created_by`, routes.ts:1900)。
- `/api/admin/mrrj-sync/*`(在 `api/src/index.ts`, 不在 lean routes)— **不走 JWT 角色**, 改用 `mrrjAdminSecret(c)`: 校验 `MRRJ_SYNC_SECRET`(或 `INGEST_SECRET`)与 `Authorization: Bearer` / `x-mrrj-sync-secret` 头; 未配置→503, 不匹配→401(index.ts:86-96)。
- 无 `SELF_ONLY` 直接作用于本域端点(SELF_ONLY 主要在员工自助/考勤域)。
- **客户门户**: 本域端点均不开放给 `customer` 角色; 客户侧只读自己的卡/订单走 `registerAuth` 内 `/api/customer/*`(如 customers 的 `card_balance_cents` 聚合), 不能直接 POST 订单/调卡。

### 链路

- 收银建单→收款(线下):`收银台(web POS, 3100) → POST /api/orders → 写 orders+order_items(+createCommissionForItem 写 commission_entries) → POST /api/orders/:id/payments → DB.batch[INSERT payments → UPDATE member_cards → INSERT card_transactions] → POST /api/orders/:id/close → patch orders + creditCardsForClosedOrder(写 customer_value_lots/movements)`。卡支付不出网。
- 在线收款(PSP):`收银台 → POST /checkout → INSERT payment_intents(pending) → PSP adapter.createCheckout(出网 PSP) → 返回 checkout_url/qr → 顾客付款 → PSP → POST /api/webhooks/:provider(回 salon-os) → verifyWebhook 验签 → DB.batch[UPDATE payment_intents=paid WHERE status='pending' → INSERT payments] → recalcOrder → 自动 close + 提成 approved + creditCardsForClosedOrder`。
- 打印:本域不直接调 19911 打印代理(打印在 POS/小票域)。
- 历史导入(一次性 ETL):`MRRJ 导出 JSONL → migration/transform/seed_data.py(Python) → out/30_orders_*.sql → apply 到 staging txn_orders 表`。该 ETL 与 lean `orders` 表分离, 写的是 `txn_orders(id, legacy_id, order_sn, …)`(seed_data.py:345/370)。
- 增量同步(常态):`Cron 18:00 UTC 或 POST /api/admin/mrrj-sync/run → runMrrjSync → mrrj client 拉源(出网 MRRJ) → 按 checksum 比对 mrrj_sync_items → INSERT/UPDATE mrrj_sync_items + 更新 mrrj_sync_cursors + 收尾 mrrj_sync_runs`(sync.ts:140-431)。**注: sync.ts 仅写三张 `mrrj_sync_*` 账本表(raw_json+checksum), 不在此文件直接 upsert 进 lean `orders`/`customers`; `target_table`/`target_id` 字段为投影到业务表预留(推断: 实际投影逻辑不在 sync.ts 内)。**

### 储存

- **事务边界(DB.batch 原子)**:
  - 收款带卡:`payments` 插入 + `member_cards` 扣减(`WHERE … balance_cents >= ?` 防透支)+ `card_transactions` 记账, 三条一个 `c.env.DB.batch(payStmts)`(routes.ts:1421-1428)。
  - 作废:`orders`/`payments`/`commission_entries` 三条 UPDATE 一批(routes.ts:1507-1511)。
  - webhook 入账:`payment_intents`→paid(`WHERE status='pending'` 防并发重复)+ `payments` 插入, 一批(routes.ts:1903-1906)。
  - 卡调整 `createCardTxn`:用单条 `UPDATE member_cards … WHERE … balance_cents + ? >= 0` + 校验 `meta.changes !== 1` 抛错(routes.ts:1937-1940), 非 batch 但用条件更新保证不出负。
- **唯一键/幂等**:
  - `orders.idempotency_key` 部分唯一索引(routes.ts 建单先 `SELECT … WHERE idempotency_key = ?`, 命中则返回既有单 + `idempotent:true`, routes.ts:1281-1284)。
  - `order_no` 缺省生成 `SO-{YYYYMMDD}-{id.slice(-8)}`(routes.ts:1288), 靠 `order_no UNIQUE` 兜底。ETL 侧用源 `id` 作主键、`order_sn` 只作普通列(不当唯一键), 从而避免历史 `order_sn` 重复撞唯一键(seed_data.py:440-442 `id=oid, legacy_id=oid, order_sn=order_sn`)。
  - `payment_intents UNIQUE(provider,external_ref)`:webhook 用 `WHERE provider=? AND external_ref=?` 定位意图, `status==='paid'` 直接返回 `already:true` 实现幂等(routes.ts:1887-1889)。
  - `mrrj_sync_items UNIQUE(endpoint,source_store_id,source_id)`:同步用 checksum 比对决定 inserted/updated/unchanged(sync.ts:239 读旧 checksum)。
- 全表 `*_cents` 字段带 `CHECK (… >= 0)`, `payments.amount_cents`/`refunds.amount_cents` 为 `> 0`; 金额一律以分(integer cents)存储, 无浮点。

### 合规

- **GST**:`entities.gst_registered`/`gst_number`、`stores.default_gst_mode`、`services/products.gst_mode`(inclusive/exclusive/exempt)、`settings.gst_rate_bps`(seed 为 900=9%)。订单存 `taxable_amount_cents`/`gst_cents`; 储值卡用 `customer_value_lots.gst_treatment`(stored_value_defer_to_redemption / specified_package_taxed_at_sale / taxed_at_redemption / non_gst_legacy)+ `origin_gst_rate_bps` 做储值的 GST 递延/历史税率快照, 直接对应 IRAS 储值卡按兑付计税口径。
- **CPF / SDL / 外劳 levy**:`payroll_rule_versions`(rule_type=cpf/sdl/wp_levy/sp_levy…)为版本化规则源; `staff_employment_terms.cpf_status`/`sdl_exempt`、`staff_work_passes.levy_type`/`levy_skill_tier`; 计算落 `cpf_calculations`/`sdl_calculations`/`levy_calculations`(均带 `rule_version_id` FK 可追溯到当时规则版本)+ `payroll_runs`/`payroll_items` 汇总。`cpf_calculations` 区分 `ordinary_wage`/`additional_wage`(对应 OW/AW 上限规则)。
- **IR8A**:无专表, 由 `payroll_items`(各 `*_cents` + `statutory_calc_json`)聚合产出(报表端点 `GET /api/reports/ir8a` 在合规/报表域)。
- **PDPA(客户数据)**:`customers.marketing_consent`(营销同意位)、敏感字段最小化存储(`staff.nric_fin_last4`/`bank_account_last4`、`staff_work_passes.pass_no_last4` 只存末 4 位)、`customer_notes.visibility`(staff/manager/private)分级可见。
- **审计**:`audit_logs`(`old_json`/`new_json`/`actor_ip`/`request_id`)对建单/收款/退款/作废/卡调整/checkout/webhook 全部 `audit(...)` 落痕(routes.ts:1348/1430/1493/1518/1840/1914/2062); 同步侧用 `mrrj_sync_runs`/`mrrj_sync_items` 留存 `raw_json` 作可回溯证据链。
- **注意(推断)**:seed.lean.sql 的 `entities.uen = 'TBD000000A'`、`store_hq` 地址 `'Singapore'`/邮编 `'000000'` 是引导占位, 非真实租户登记数据; 正式部署需替换为 BB Studio Pte Ltd 的真实 UEN/CPF/MOM 号(`cpf_submission_no`/`mom_account_ref` 字段已就位但 seed 未填)。

---

## 13. 基础设施与部署

> 范围说明:本域不是某一组业务端点,而是把三个服务跑起来 + 配通认证/CSP/cookie/cron 的"地基"。下面只记录仓库里真实存在的配置与代码;凡推断处明确标注"(推断)"。
> **务必注意的两处"给定事实 vs 仓库现状"出入**(见末尾「事实校正」),不要把交接事实当成当前代码。

### 功能清单

逐个列出基础设施相关的真实端点 / 配置项(做什么 — 路径/方法 / 证据 file:line):

**API 服务自身端点(`api/src/index.ts`,非 lean 业务路由)**
- `GET /` — 服务自检,返回 `{service:"salon-os-api", mode:"lean-os", env, status:"live"}`。`index.ts:40-47`
- `GET /health` — 健康检查 + 绑定探针:返回 `ok/ts/env/schema` 及 `bindings.{TOKENS,CACHE,IMPORTS,DOCS,RECEIPTS,DB}` 布尔、`probes.{db, table_count}`(`SELECT COUNT(*) FROM sqlite_master WHERE type='table'`)。`index.ts:49-77`
- `GET /api/admin/mrrj-sync/runs` — 列 MRRJ 同步 run(`?limit` 默认 20)。`index.ts:110-115`
- `GET /api/admin/mrrj-sync/items` — 列 MRRJ 同步 item(`?limit` 默认 50)。`index.ts:117-122`
- `POST /api/admin/mrrj-sync/run` — 手动触发 MRRJ 外部同步(支持 `date/full/dry_run/endpoints/store_ids`,默认 `dryRun=true`)。`index.ts:124-138`
- `scheduled(...)` — Workers Cron handler,每日跑 `runMrrjSync({mode:"scheduled", date:yesterdaySgt(), dryRun:false})`,经 `ctx.waitUntil` 异步执行。`index.ts:140-164`;cron 表达式 `"0 18 * * *"`(=18:00 UTC=02:00 SGT)在 `wrangler.toml:52-53`。
- 全局中间件:每请求 `PRAGMA foreign_keys = ON`(`index.ts:14-21`)+ CORS(白名单见下,`index.ts:23-38`)。

**POS 打印代理端点(`pos-agent/server.mjs`,独立 node 进程,监听 `127.0.0.1:19911`)**
- `GET /status` — 健康 + 配置 + 驱动信息(免鉴权)。`server.mjs:162-173`
- `POST /print` — 打小票,body 接受 `{receipt}` / `{escpos:[...]}` / `{text}`。`server.mjs:177-198`
- `POST /drawer/open` — 踢钱箱。`server.mjs:200-207`
- `GET /jobs` — 最近 20 条打印任务(mock 驱动落 `jobs/<ts>.{bin,txt}`)。`server.mjs:209-217`
- 监听绑定:`server.listen(cfg.port, '127.0.0.1', ...)`,仅本机回环。`server.mjs:222`
- 驱动 `POS_PRINTER_DRIVER`:`mock`(默认,落文件)/ `network`(TCP 连 `POS_PRINTER_HOST:9100` 写裸字节)/ `system`(Linux/Mac `lp -o raw`,Windows `copy /b ... PRN`)。`server.mjs:87-120`

**部署配置(无端点,但属本域核心)**
- `web/next.config.ts` — 全站安全头(CSP / X-Frame-Options / X-Content-Type-Options / Referrer-Policy / Permissions-Policy)`headers()` 应用于 `source:'/(.*)'`(`next.config.ts:99-106`);dev `rewrites()` 把 `/api/:path*` 代理到 `${API_DEV_PROXY_TARGET}/:path*`(`next.config.ts:107-117`);`images.unoptimized=true`(Workers edge 不支持 Image Optimization,`next.config.ts:91-94`);`allowedDevOrigins` 放行 `*.trycloudflare.com / demo.salonosg.com / *.salonosg.com`(`next.config.ts:90`)。
- `web/src/middleware.ts` — 边缘认证网关:locale 解析 → 公共路由放行 → JWT 校验 → 路由级 RBAC → 注入 `x-user-*` 身份头(详见「权限」「链路」)。
- `api/wrangler.toml` — Workers 部署清单:custom domain `api.salonosg.com`、`[vars]`、KV×2、R2×3、D1、cron。

**服务进程(给定的已核实部署事实,无对应仓库端点;`pos-agent/salon-pos-agent.service` 为唯一在仓 systemd 单元)**
- `salon-api` = `wrangler dev --local`(Miniflare),D1 持久化于 `api/.wrangler/state`,端口 8787。
- `salon-web` = `next start`,端口 3100。
- `salon-pos-agent` = `node server.mjs`,端口 19911;在仓单元 `pos-agent/salon-pos-agent.service` 设 `POS_PRINTER_DRIVER=mock`、`POS_AGENT_PORT=19911`、`WorkingDirectory=%h/salon-run/pos-agent`、`Restart=on-failure`。

### 权限

**API 服务端点鉴权(均不走 lean `guard()`/`storeAllowed`,自带独立鉴权)**
- `GET /`、`GET /health`:无鉴权,公开探针。`index.ts:40-77`
- `GET|POST /api/admin/mrrj-sync/*`:用 `mrrjAdminSecret(c)` 共享密钥鉴权 —— 比对 `MRRJ_SYNC_SECRET ?? INGEST_SECRET`,从 `Authorization: Bearer` 或 `x-mrrj-sync-secret` 头取;未配置返回 503,值不符返回 401。`index.ts:86-96, 110-138`。**不涉及 JWT/lean_role,与 owner/area_manager 等角色体系无关。**
- CORS 白名单(`index.ts:23-28`)严格枚举:`https://salonosg.com`、`https://www.salonosg.com`、`https://salon-os-web.dinggege125.workers.dev`、`http://localhost:3000`;`credentials:true`;允许头 `Authorization/Content-Type/x-store-id/x-request-id`。

**Web middleware 路由级 RBAC(`web/src/middleware.ts`)**
- 公共段免认证:`/login`、`/c`(客户门户)、`/demo`、`/403`,以及根路径 `/`(`PUBLIC_SEGMENTS` `middleware.ts:19, 116-120`)。
- 非公共路由必须持有效 `salon_os_session` JWT,否则 302 到 `/<locale>/login?reason=auth|expired`;`JWT_SECRET` 缺失时按未认证处理(防静默绕过)。`middleware.ts:203-220`
- 临时会话(`payload.purpose==='password-change'`)被强制困在 `/change-password|/logout|/login`,其余跳 `/change-password`。`middleware.ts:106, 222-230`
- `PROTECTED_ROUTES` 路由级权限表(页面渲染前拦截,`middleware.ts:60-64`):`/wa→wa.read`、`/admin→admin.access`、`/settings→settings.view`;命中后用 `PERMISSIONS[key].roles` 字面匹配 `payload.role`,不在则 302 到 `/<locale>/403?reason=<key>&from=<path>`(`middleware.ts:179-189, 243-251`)。注释明确 boss 不在此做 bypass(`middleware.ts:86-97`)。
- `matcher` 排除 `_next/api/favicon.ico/manifest.json/sw.js/workbox-*/icon-*/apple-touch-icon*/robots.txt`(`middleware.ts:314-320`);注意 `api` 被排除 → middleware **不**校验 `/api/*`(那是 API 侧 `guard()` 的事)。
- **客户门户单独说**:`/c/*` 在 `PUBLIC_SEGMENTS` 里,middleware 完全放行不校 `salon_os_session`;客户会话是 API 侧另设的 `salon_customer_session` cookie(`routes.ts:735-736`),Max-Age 2592000(30 天),与员工 cookie 体系隔离。

**POS 打印代理鉴权(`server.mjs`)**
- 可选 Bearer:`cfg.token`(`POS_AGENT_TOKEN`)未配置则全放行;配置后除 `/status` 外都要 `Authorization: Bearer <token>`(`server.mjs:133-137, 175`)。在仓 systemd 单元未设 token → 当前为无鉴权回环服务(推断:仅靠 `127.0.0.1` 绑定 + CORS origin 白名单防护)。
- CORS origin 默认仅 `http://localhost:3100,http://127.0.0.1:3100`(`server.mjs:76`)。

### 链路

**员工端认证主链路**
`浏览器(web:3100)` → `middleware.ts(读 salon_os_session cookie → verifyJwt(JWT_SECRET) → 路由 RBAC → 注入 x-user-id/role/store-id/store-ids/entity-ids/lean-role/scope/name/purpose 头)` → `RSC/页面 layout` → `lib/api/client.ts apiGet`(`credentials:'include'` + 自动注入 `?storeId=`)→ `/api/*`(同源经 dev rewrite,或生产直连 `https://api.salonosg.com`)→ `Hono guard()` 二次鉴权 → `c.env.DB`(D1)。证据:`middleware.ts:253-311`、`client.ts:8-32, 52-60`、`next.config.ts:107-117`。

**生产 vs 本地的 API base / cookie 落点**
- 生产:`NEXT_PUBLIC_API_BASE_URL` 未设 → 默认 `https://api.salonosg.com`(`client.ts:31-32`、`auth/api.ts:24`);跨子域 cookie 靠 `AUTH_COOKIE_DOMAIN=.salonosg.com`(`wrangler.toml:14-19`)。
- 本地自托管(给定事实):`web/.env.local` 设 `NEXT_PUBLIC_API_BASE_URL=`(空)→ 同源 `/api/*`;`API_DEV_PROXY_TARGET` 带 `/api` → Next rewrite 转 8787;`api/.dev.vars` 不设 `AUTH_COOKIE_DOMAIN`(`wrangler.toml [vars]` 在 dev 不生效/留空)→ 浏览器按签发 host 落 **host-only cookie**,与 Next 同源,middleware 才读得到。注释链路见 `next.config.ts:6-19`、`auth/api.ts:14-24`。

**MRRJ 外部同步链路**
`cron(0 18 * * *) 或 POST /api/admin/mrrj-sync/run` → `scheduled()/runMrrjSync(env)` → `mrrj/client + mrrj/sync`(外部 MRRJ 接口,凭 `MRRJ_MOBILE/MRRJ_PASSWORD`)→ 写 D1 同步表。`index.ts:124-164`;开关 `MRRJ_SYNC_ENABLED="0"` 默认关(`wrangler.toml:22`)。**这是唯一会主动调外部第三方的基础设施链路。**

**POS 打印链路(硬件侧)**
`收银台浏览器(web:3100)` → `(应)POST http://127.0.0.1:19911/print {receipt|escpos|text}` → `pos-agent driver` → `mock 落文件 / network TCP→打印机:9100 / system lp|copy /b` → 物理小票 + 钱箱。`server.mjs:177-207, 87-120`。
**注意:`web/src` 内无任何对 19911 / `/print` / `/drawer/open` 的调用代码**(grep 仅命中 fixtures 里 `1991` 误匹配)——即浏览器→打印代理的前端 wiring 当前不在 web 仓库里,代理为可独立验证的命令服务(推断:前端调用尚未接入,或在桌面外壳层)。

### 储存

本域基本不直接持有业务表,关键储存事实如下:

- **D1 唯一数据库**:`wrangler.toml:45-48` 绑定 `binding="DB"`、`database_name="sg"`、`database_id=b1347651-...`;`api/.wrangler/state` 为本地 Miniflare 持久化目录(给定事实)。`/health` 通过 `sqlite_master` 计表数作探针(`index.ts:53-58`)。全部 52 业务表的物理载体即此 D1。
- **KV ×2**:`TOKENS`(id 6a901f30...)、`CACHE`(id dc9ffbdc...)。`wrangler.toml:25-31`。用途(推断:令牌/缓存),本配置文件未含读写代码。
- **R2 ×3**:`IMPORTS`(`salon-os-imports`)、`DOCS`(`salon-os-docs`)、`RECEIPTS`(`salon-os-receipts`)。`wrangler.toml:33-43`。对象存储(导入文件/文档/小票),非关系表。
- **会话 cookie(非表,但是会话状态储存)**:员工 `salon_os_session`(`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=<可变>`,域取 `AUTH_COOKIE_DOMAIN`,`routes.ts:152-160`);客户 `salon_customer_session`(Max-Age 2592000,`routes.ts:735-736, 757-758`)。Cookie 值即 JWT,无服务端 session 表(推断)。
- **事务边界(DB.batch)**:本域端点不写业务表,故**无 `DB.batch` 原子事务**;钱/卡原子写在各业务域(orders/payments/commission)内,不在基础设施层。`/health` 与 `/` 仅只读 `SELECT`。
- **唯一键/幂等**:基础设施端点无幂等键;`POST /api/admin/mrrj-sync/run` 默认 `dryRun=true`(`index.ts:132`)作为安全默认,幂等由 `mrrj/sync` 内部 run/item 去重负责(本文件未含,推断)。
- **POS 代理本地储存**:mock 驱动落 `jobs/<ISO-ts>.{bin,txt}`(`server.mjs:115-119`),非数据库,纯本机文件,用于核对。

### 合规

- **PDPA(客户数据)**:本域最直接的合规面是**会话/PII 边界**。middleware 把 `/wa→wa.read`(WhatsApp 含手机号+消息体)、`/admin`、`/settings` 在页面渲染前做路由级拦截,注释明确是修 "staff 凭 URL 直达 `/wa/history` 读全量手机号" 的 PII 泄露(`middleware.ts:24-51`);员工 cookie `HttpOnly+Secure+SameSite=Lax`、`x-user-name` 对中文做 `encodeURIComponent`(`middleware.ts:279, 152-160`)。CSP `frame-ancestors 'none'` + `X-Frame-Options: DENY` 双保险防点击劫持窃数据(`next.config.ts:47, 79`)。
- **审计**:本域不直接写审计表;但 CORS 允许 `x-request-id` 头(`index.ts:36`)、MRRJ 同步留 run/item 记录(`index.ts:110-122`)构成可追溯线索(推断:审计明细在各业务域,不在此层)。
- **GST / CPF / IR8A / SDL**:**无直接合规面**。基础设施层不计税、不算薪、不出报表;这些在 payments/commission-payroll/reports 域,本层仅提供其运行时(D1/Workers/cookie)。

---

### 事实校正(交接事实 vs 当前仓库现状,务必交叉核对)

1. **CSP 未含本地 POS 放行**:给定事实称 "CSP connect-src 加了 `http://127.0.0.1:* http://localhost:*` 放行本地 POS 代理",但当前 `web/next.config.ts:75-77` 的 `connect-src` 仅为 `'self' https://api.salonosg.com https://static.cloudflareinsights.com`,demo 模式额外加 `ws: wss:`——**无任何 `127.0.0.1`/`localhost` 项**。即:按当前 CSP,浏览器直接 fetch `http://127.0.0.1:19911` 会被 connect-src 拦截。需确认是回退了还是事实过期(我倾向:当前文件未含该放行,这是真实状态)。
2. **on-disk `web/.env.local` 是 DEMO 配置,不是自托管配置**:实际文件为 `NEXT_PUBLIC_DEMO_MODE=1`、`DEMO_MODE`、`NEXT_PUBLIC_API_BASE_URL=`(空、同源命中本仓库 demo handler/404),**没有 `API_DEV_PROXY_TARGET`**。给定的 "带 /api 的 API_DEV_PROXY_TARGET + 与 api 同值 JWT_SECRET" 自托管配置不在当前磁盘文件里(可能在 `salon-run` 运行副本而非仓库)。demo 模式会让 `next.config.ts:70-77` CSP 放行 `'unsafe-eval'` 与 `ws:/wss:`,生产构建不设 `NEXT_PUBLIC_DEMO_MODE` 时回到严格 CSP。
3. **`api/.dev.vars` 仅含 `INGEST_SECRET` 与 `JWT_SECRET`**(均有值,已脱敏),**不含 `APP_ENV`/`AUTH_COOKIE_DOMAIN` 键**——与 "AUTH_COOKIE_DOMAIN 空→host-only cookie" 一致(键缺失即等同空,`routes.ts:152-153` 三元判定为假 → 不加 Domain → host-only)。`APP_ENV`/`AUTH_COOKIE_DOMAIN` 生产值由 `wrangler.toml [vars]` 提供(`production` / `.salonosg.com`),dev `--local` 下不应用该 production vars。

---

# 附录 A · 计数口径、未启用对象与已知缺口

本附录由对抗式完整性校验 agent 核对 `routes.ts` / `index.ts` / `schema.sql` / `wrangler.toml` 得出,用于校正正文中可能的口径偏差,并诚实标注"建了但没用"的对象。

## A.1 端点/表 真实口径

- **API handler 数**:`routes.ts` 有 85 条字面 `app.<method>(` 调用,其中 2 处(L2520、L3114)是 for 循环模板,展开为 3 个 payroll-status + 10 个 export = 13 个真实 handler,故 `routes.ts` 约 **96 个可达 handler**。
- `index.ts` 另加 `GET /`、`GET /health`、`/api/admin/mrrj-sync/*`(5 个)及导出的 `scheduled()` cron。
- **POS 代理**是独立 Node 服务,另有 4 个端点(`/status`、`/print`、`/drawer/open`、`/jobs`),不经 D1。
- **数据表**:`schema.sql` 实有 **52 张业务表**(`audit_log` 单数、`sqlite_master`、`DB` binding 均非业务表)。

## A.2 建了但 lean 代码未启用的对象(schema present, no read/write)

| 对象 | 状态 | 证据 |
|---|---|---|
| `report_exports` 表 | 建表未写入 | routes.ts 零引用 |
| `payment_settlement_items` 表 | 建表未读写 | routes.ts/index.ts 零引用 |
| `customer_value_lots` / `customer_value_movements` 表 | lean 未启用(储值改走 member_cards/card_transactions) | routes.ts 零引用 |
| `levy_calculations` 表 | **只读不写** | L2475 单条 SELECT,无 INSERT/UPDATE → 外劳 levy 计算结果未落库(已知缺口) |
| 储值卡 `bonus_*` 赠金字段 | lean 未启用 | 相关 movements 表零引用 |

## A.3 范围/实现的诚实标注

- **客户门户实为单一聚合端点**:仅 `login` / `me` / `logout` 三个端点;`GET /api/customer/me`(L740-754)一次返回 储值卡余额合计 + 最近 10 条预约 + 最近 10 条订单,**没有**独立的 `/api/customer/appointments|orders|cards` 端点。正文若读起来像有多个门户端点,以此为准。
- **部分 web 页面仍是 FIXTURES / mock**:某些设置页与 `/m/clock` 等当前渲染假数据或打 Next.js mock 路由,未接真实 API(推断为未完成对接)。本文档以**后端真实端点**为准绳,web 页面对接状态需逐页核。
- **cron**:`wrangler.toml` `crons=["0 18 * * *"]`(每日 18:00 UTC)触发导出的 `scheduled()`。
- **web 页面计数**(99 个 `page.tsx`、约 20 个设置页)未在本轮逐页重数,属未独立核实项。

## A.4 本文档的生成与可信度

- 生成方式:13 个域 agent 各读指定 `file:line` 真实代码并产出结构化章节 → 1 个对抗式完整性 agent 对照"路由/表清单"挑漏与未证实声明 → 1 个汇总 agent 写顶层总览。
- 已核实(VERIFIED):report_exports 未用、levy_calculations 只读、客户门户单端点、customer_value_* 未用、cron 表达式。
- 凡正文标注"(推断)"者为未经端点直接证实的推论,使用前请核对代码。

---

# 附录 B · 本轮变更与新增链路(2026-06-01)

> 补充本文档主体生成后新增的端点、数据流与修复。薪酬合规权威细节见 [`SG-PAYROLL-COMPLIANCE.md`](./SG-PAYROLL-COMPLIANCE.md)。

## B.1 新增端点

| 端点 | 功能 | 权限 |
|---|---|---|
| `GET /api/payroll/readiness?entity_id=&period_start=&period_end=` | 跑薪前**数据完整性门禁**:逐 active 员工查 DOB / 雇佣条款 / cpf_status / 外劳 work pass+skill_tier,缺啥红牌列出 | owner / payroll_admin / accountant / area_manager(非 owner 限本 entity) |
| `GET /api/payroll/runs/:id/statutory` | **缴纳/对账摘要**:CPF EZPay(每员工 OW/AW/雇员雇主额+总额)、levy 对账(每外劳 tier+月费)、SDL 总额、各截止日(CPF 次月14 / levy GIRO 次月17 / IR8A 次年3-1) | owner / payroll_admin / accountant(非 owner 限本 entity) |

## B.2 端到端链路:HR 维护 → 算薪 → 缴纳

`HR 维护人员变动(residency / DOB / work pass / 雇佣条款)` → `GET /readiness 门禁(缺数据红牌, 补齐才放行)` → `POST /payroll/runs → buildPayrollItems(底薪 + 提成 + approved 调整 → CPF Table1/2/3 + levy 边际分档 + SDL)` → 写 `payroll_items` + `cpf/sdl/levy_calculations` → `GET /statutory(汇成 CPF EZPay 摘要 / levy 对账 / 截止日)` → HR 经 GIRO / CPF EZPay 缴款 + 对 MOM 账单。

## B.3 合规口径修正(真实官方费率)

- CPF OW 月顶 **S$7,400 → S$8,000**(2026-01-01);费率改用真实 **Table1**(公民/PR≥3年)/**Table2**(PR 1年 G/G)/**Table3**(PR 2年 G/G),修正 PR year2 旧 /2 近似 18.5% → 24%。
- 外劳 levy:flat → **服务业边际分档**(DRC 35%;T1≤10% / T2≤25% / T3≤35%;basic $450/$600/$800、higher $300/$400/$600),按公司外劳占比 `computeEntityLevyTiers`;费率在 `manual_current_levy` 的 `rules_json` 可配。
- `levy_calculations` 现真正落库(原只算不存),记 `sector/tier/quota_snapshot_json`。S Pass levy = $650 单一;SDL 0.25% / min$2 / max$11.25 / cap$4500。

## B.4 修复的 P0/P1(均真机带数据验证 + Codex 复审)

| 级别 | 问题 | 修复 |
|---|---|---|
| P0 | approved payroll 调整从不计入工资 | buildPayrollItems 累加 → gross / CPF 附加基数 / SDL 基数 |
| P0(预存) | recalc 删 payroll_items 前未删 cpf/sdl/levy 子行(FK 无 CASCADE)→ 有薪资数据即 FK 崩 | 先删三张子表再删 items |
| P0 | commission recalc/approve 跨店越权 | scopeForStore 过滤 |
| P0(Codex) | payroll 写端点(recalc/adjustments/mark-paid)缺 entity scope | 加 `payrollRunScope` |
| P0(Codex) | 负调整(扣款>应发)静默吞 | CPF/SDL 基数 floor 0 + gross/net clamp 0(schema gross≥0)+ deduction 如实记;carry-forward 列为已知限制 |
| P1 | orders close 非原子(入卡失败留脏单) | 先入卡再标 closed |
| P1 | /payroll/runs/:id、/settings/stores scope 泄露 | 按 entityIds/storeIds 过滤 |
| P1 | 合规 4 页(gst/ir8a/cpf/f5)用 fixtures;/m/clock 调错路径 | 改调真 API;→ `/api/mobile/clock` |

## B.5 仍未实现(诚实清单)

外劳 quota / LQS 自动校验、IR8A AIS 文件导出、CPF 低薪过渡档($50–$750)、PR Full-rate(需 CPF Board 批)、超额扣款 carry-forward 下月、S Pass 合格薪金校验。
