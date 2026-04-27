# C8 · Auth Login(WebAuthn + JWT + Argon2id)

> **Phase 0 完成 2026-04-24**(简化版上线 · 真账密 + JWT · 无 WebAuthn · 无 Argon2id)
> **Phase 3 后续**:Codex · 升 Argon2id + WebAuthn passkey + rotation + refresh token(依赖 E1)

## Phase 0 已交付(2026-04-24)

- ✅ `POST https://api.salonosg.com/auth/login` · PBKDF2-SHA256 · 100k iter · 16-byte salt
- ✅ `GET https://api.salonosg.com/auth/me` · Bearer token
- ✅ `POST https://api.salonosg.com/auth/logout` · 清 `.salonosg.com` session cookie
- ✅ HS256 JWT · 7 天过期 · secret 在 Worker `JWT_SECRET` (wrangler secret)
- ✅ `sys_users` + `sys_user_roles` + `sys_roles` seed 4 账号 + 5 roles
- ✅ Web 登录页去 mock · `lib/auth/api.ts` 真调 API · 存 token to localStorage + marker cookie
- ✅ 中文错误文案映射(INVALID_CREDENTIALS → "账号或密码错误" 等)

**4 个 seed 账号**(所有初始密码都 `salon2026`,Joe 上线后立刻改 + 分发):

| login_name | role | 初始密码 |
|---|---|---|
| `joe` | boss | `salon2026` |
| `finance` | finance | `salon2026` |
| `manager` | manager | `salon2026` |
| `staff` | staff | `salon2026` |

## Phase 0.5 紧急补(2026-04-24 上线后发现 · 高优先级)

上线发现 role-based enforcement 几乎空白 · 列具体任务(也进 `02-TODO-ALL.md` 🔴 节):

- **C8-A** middleware 升 JWT decode + `role × path` 查 `permissions.ts` 做路径 gate(现只验 cookie 存在)
- **C8-B** 前端大部分页面没挂 role guard(dashboard/cashier/members/reports 都裸奔)· 要加 `requirePermission()` 调用
- **C8-C** 后端 API middleware 验 JWT + role check(准备 D1-D5 接真数据前必须有)
- **C8-D** Logout 按钮 + 修改密码页(初始 `salon2026` 必须能改)
- **C8-E** 失败锁定友好提示(5 次锁 5 分钟的 UX)
- **C8-F** Token refresh(30d) + 过期 silent re-auth
- **C8-G** 前端统一 `apiFetch()` helper 自动带 Bearer(不然每页都要重写)

## Phase 3 待补(Codex · 等 E1 完成)

- Argon2id 代替 PBKDF2(更抗 GPU 爆破)
- WebAuthn passkey 注册 / 认证 ceremonies · rpId = `salonosg.com`
- Refresh token 30d rotation + jti revocation(KV 支持)
- JWT secret 版本化(`JWT_SECRET_V1` / `V2` + `kid` claim)
- Rate limit:失败 5 次锁 5 分钟(KV)
- `permissions.ts` 22 条 key(已在 web/src/lib/permissions.ts · 后端复用)

## 原始 Scope(历史参考 · 2026-04-23 Codex 派单前初稿)

## Goal

- 真账密登录(员工手机号 + 密码)
- Argon2id 哈希
- JWT(HS256)· 签名 secret 在 CF secret
- RBAC(boss / finance / manager / staff / customer)
- WebAuthn passkey 可选二因素(SG ETA 2010 §8 法律等效,双签用)
- Rate limit:5 次失败锁 5 分钟(用 KV 计数)

## 要改 / 新建

```
api/src/auth/
  ├── hash.ts             Argon2id wrapper(用 @noble/hashes / bcrypt-wasm)
  ├── jwt.ts              sign/verify HS256
  ├── permissions.ts      5 role × permission map (C6 source of truth)
  ├── webauthn.ts         registration + authentication ceremonies
  ├── ratelimit.ts        KV-backed failed attempt counter
  └── handlers.ts         /auth/login /auth/register /auth/logout /auth/me

api/src/middleware/
  └── auth.ts             Bearer JWT → c.set("user", { id, role, storeId, entityIds })

api/src/index.ts          register auth routes + middleware

web/src/lib/auth/
  ├── mock.ts             DELETE(保留用到的 Session type export)
  └── session.ts          NEW · 真 fetch /auth/login /auth/me · 存 httpOnly cookie

web/src/app/(auth)/login/page.tsx   改 form action 调真实 /auth/login
```

## Schema 补充(已在 sys_users · 暂不改)

已有:`login_name` / `password_hash` / `webauthn_key` / `employee_id` / `status` / `failed_login_count` / `locked_until`

需要种的 seed:
- 1 个 boss 账号:login_name=`+65xxxx`(Joe)· password_hash=Argon2id · role=boss
- Seed 脚本:`api/db/seed-users.sql` · wrangler d1 execute apply

## 关键约定

- JWT payload:`{ sub: userId, role, storeId?, entityIds: string[], iat, exp, jti }`
- Expiry:7d access + refresh via `/auth/refresh`
- 登录 rate limit key:`ratelimit:login:<login_name>` 5 次失败 → lock 300s
- JWT secret 要版本化:`JWT_SECRET_V1` / `JWT_SECRET_V2` + `kid` claim。新 token 永远签最新版本，验签按 `kid` 找对应 secret。rotation = 上新 `V2` 后保留 `V1` 直到旧 token 过期。
- Revocation 走 KV:`revoked_jti:<jti>`，TTL = token 剩余寿命。
- Refresh token = 30d `httpOnly` cookie，use 时 rotate，旧 refresh token 写 revoked。
- WebAuthn rpId:`salonosg.com`
- CORS 要允 `https://salonosg.com`(web frontend)

## 验收标准

1. ✅ `/auth/register` 允许 boss 创建新员工账号(需已登录 boss)· body `{ login_name, password, employee_id, role }`
2. ✅ `/auth/login` body `{ login_name, password }` → 200 + httpOnly cookie + JSON session
3. ✅ 错误密码 401 · 5 次锁 5 分钟
4. ✅ `/auth/me` 返回当前会话的 session(role / storeId / entityIds)
5. ✅ `/auth/logout` 清 cookie
6. ✅ 中间件 `auth.ts` 对受保护路由自动验签 · 失败 401 · 成功注入 `c.get("user")`
7. ✅ `web/login` 页面实际调 `/auth/login` · 登录成功跳 `/` · 失败显 error toast
8. ✅ Playwright E2E:登录 → 看到 dashboard 欢迎语 · 登出 → 回 login
9. ✅ Seed boss 账号(Joe 手机号)· 密码临时发给 Joe 让他改
10. ✅ WebAuthn:`/auth/webauthn/register/begin` + `/complete` · `/auth/webauthn/authenticate/begin` + `/complete`(实际未强制启用,先建 endpoint 供 Phase 3 dual-sign 用)

## Secrets 要配

```bash
cd /mnt/d/claude-code-cli/wsl/projects/salon-os/api
wrangler secret put JWT_SECRET              # 64 chars random
wrangler secret put WEBAUTHN_RP_ID          # salonosg.com
```

## 非目标(不在本合同)

- 不做 SSO / OAuth(未来)
- 不做多因素强制(Phase 3 UAT 后再打开)
- 不做 customer 账号(C3 会员合同管)

## 2026-04-24 Scope 扩展(Joe 拍板)

`permissions.ts` 权限字典必须至少包含(下游 C2/C5/C6/C13 依赖):

```ts
// 钱 = 高级权限 · coupon/gift = 会计级 · boss 兜底
export const PERMISSIONS = {
  // 收银侧(所有店员可用)
  'pos.create_order':           ['staff','manager','finance','boss'],
  'pos.apply_coupon':           ['staff','manager','finance','boss'],  // 输入优惠码
  'pos.apply_gift':             ['staff','manager','finance','boss'],  // 输入兑换码
  'pos.request_discount':       ['staff','manager','finance','boss'],  // 发起折扣申请

  // 折扣审批(按 sys_settings.discount.approval_tiers 分层)
  'pos.approve_discount.small': ['manager','finance','boss'],
  'pos.approve_discount.mid':   ['finance','boss'],
  'pos.approve_discount.large': ['boss'],

  // 优惠券/礼品管理(= 钱 · 只 finance/boss)
  'coupon.create':              ['finance','boss'],
  'coupon.issue_batch':         ['finance','boss'],
  'coupon.revoke':              ['finance','boss'],
  'gift.create':                ['finance','boss'],
  'gift.issue':                 ['finance','boss'],
  'gift.revoke':                ['finance','boss'],

  // Settings
  'settings.thresholds.edit':   ['finance','boss'],
  'settings.discount_tiers.edit': ['boss'],
  'settings.brands.edit':       ['boss'],
  'settings.gst_history.edit':  ['finance','boss'],
  'settings.departments.edit':  ['boss'],

  // 日终 / 财务
  'finance.daily_close':        ['manager','finance','boss'],  // manager+finance 双签
  'finance.daily_close.sign_off': ['finance','boss'],
} as const;
```

所有 Handler / Middleware / 前端 guard 读这张表。**禁止散在代码里判断 `user.role === 'boss'`**。

验收补充:
- ✅ `permissions.ts` 覆盖上面 22 条 key
- ✅ 单元测试:对每条 key 跑 5 role × 允许/拒绝矩阵

## Codex 提示词

```
Repo: /mnt/d/claude-code-cli/wsl/projects/salon-os

Goal: Implement real auth (WebAuthn + JWT + Argon2id) replacing web/src/lib/auth/mock.ts. Follow C8-auth-login.md contract in detail.

Key constraints:
- API framework: Hono on Cloudflare Workers
- DB: D1 `sg` with sys_users/sys_roles/sys_user_roles tables already created
- Frontend: Next.js 15 App Router (web/)
- Need Argon2id hashing (suggest @noble/hashes `argon2id` or `@node-rs/argon2` worker-compatible fork)
- Need WebAuthn server support (suggest `@simplewebauthn/server`)
- Deploy to api.salonosg.com via wrangler deploy

Acceptance: see validation checklist in C8-auth-login.md. Commit + push with tag auth-v1.
```
