# Salon OS · 新客户 Onboarding SOP

> 给销售/实施/运维用的标准作业流程:一个新美业客户(salon group)从签约到能登录使用,**规范数据怎么导入、客户拿什么登录、怎么写进库**。
> 本文所有表名/字段/流程均核对自真实代码(`api/db/schema.sql`、`api/src/lean/routes.ts`、`api/db/seed.lean.sql`、`migration/`、`docs/lean-os/schema-alignment.md`)。标 ⚠️ 的是已知坑或软约束,实施前必看。

---

## 0. 三条铁律(先记住)

1. **目标永远是 lean 新表**(`entities / stores / staff / users / customers / services / products / member_card_types / member_cards / orders / order_items / payments / …`)。这是 api 真正读取并部署的那套。
   - ⚠️ `migration/transform/*` 那整套脚本(`seed_data.py`、`apply_orders.sh`、`verify.py`)灌的是**旧迁移表**(`cst_customers / txn_orders / emp_employees / org_stores / fin_payment_methods`),那是给茂日(mrrj)历史数据用的。**新客户 onboarding 不能直接用它们灌库**——只能拿来当"清洗逻辑参考",表名/字段要按 `schema-alignment.md` 改成 lean 表。
2. **数据规范**(lean schema 强约束):金额一律 **整数 cents**(无小数/无 float);比率用 **bps**(1% = 100bps,如 `ot_multiplier_bps=15000` 即 1.5×);时间 **ISO-8601 UTC（…Z）**;手机 **E.164**(`+65…`);幂等键用 **`legacy_id` = 源系统主键**,`source='import'`。
3. **现状是单库单组**(一套 D1 `sg` 服务一个集团,靠 `store_id/entity_id` 做业务隔离)。"一客户一库"尚未实现,见 §6。

---

## 1. Onboarding 流程总览

| 步 | 动作 | 产出/验收 |
|---|---|---|
| 1 | **建库 + 种子**:`pnpm -C api d1:apply:lean`(建 51 张 lean 表 + bootstrap 种子) | `table_count` 自检通过 |
| 2 | **收集客户源数据**(门店/员工/客户/服务/商品/卡种/历史订单)+ 按 §2 模板标准化 | 每表一份 CSV/Excel,字段对齐 |
| 3 | **生成 lean INSERT SQL**(按 `schema-alignment.md` 映射,`INSERT OR REPLACE`,幂等 `legacy_id`) | 一批 `.sql` 文件 |
| 4 | **本地空库校验**:`sqlite3 :memory:` `.read` 跑通 FK/CHECK | 0 报错 |
| 5 | **灌库**:小量直接 `wrangler d1 execute`,大量分 chunk 串行 | 见 §4 |
| 6 | **对账验证**:跑 `schema-alignment.md` 的 lean 对账 SQL | 计数符 + 无负值 + 平账 |
| 7 | **开老板账号** + 生成临时密码(§3) | 客户拿到 `login_name` + 临时密码 |
| 8 | **客户首登改密**(§3) | `password_changed_at` 已写入 |
| 9 | **UAT 验收**:替换种子占位实体、双轨试运行 | 客户签字 |

---

## 2. 规范数据导入（客户要提供什么）

### 2.1 全局种子（我们建，客户不用提供）
`seed.lean.sql` 已含,执行 `d1:apply:lean` 自动写入:
- `settings.gst_rate_bps = 900`(GST 9%)
- 4 个默认 `payment_methods`:`cash / nets / paynow / member_card`
- bootstrap owner 账号(`owner / 000000`)+ `user_roles` + `user_store_access`
- ⚠️ **种子里的 `ent_main` 实体 + `store_hq` 门店是占位**(`uen='TBD000000A'`、`postal='000000'`)——onboarding 时**必须用客户真实数据替换/覆盖**,不能沿用。
- ⚠️ `payroll_rule_versions`(CPF/SDL/外劳税规则版本)**种子来源代码未见(待确认)**——上工资功能前要单独灌入并版本化。

### 2.2 客户必须提供（按导入顺序 = FK 拓扑序）

> 顺序很重要:被引用的表要先建。

```
entities → stores → [payment_methods* / service_categories / services / products /
member_card_types / commission_rules / payroll_rule_versions]
→ staff → [staff_employment_terms / staff_work_passes / staff_store_assignments]
→ users → [user_roles / user_store_access]
→ customers → member_cards
→ (历史) orders → order_items → payments → card_transactions → commission_entries
```

### 2.3 各表导入模板（关键字段）

**`entities`（法人实体，最先建）** — `schema.sql:13-28`
| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | ✅ | 主键(自定义稳定串) |
| `uen` | ✅ | 新加坡 UEN,UNIQUE |
| `legal_name` | ✅ | 法定名 |
| `entity_type` | ✅ | `pte_ltd/business/sole_prop/other` |
| `gst_registered` | ✅ | `0/1`(默认0) |
| `gst_number`/`cpf_submission_no`/`mom_account_ref`/`trading_name`/`incorporated_at` | 选 | 税务/CPF/MOM 资料 |

**`stores`（门店）** — `schema.sql:30-50`,FK `entity_id→entities`
必填:`id, entity_id, code(UNIQUE), display_name, address_line1, postal_code, service_category(hair/beauty/nail/spa/both/other), timezone(默认Asia/Singapore), status, default_gst_mode(inclusive/exclusive/exempt)`。选填:`brand_name, address_line2, phone_e164, email, opened_at`。配套可选:`store_opening_hours`、`store_holidays`。

**`staff`（员工）+ `staff_employment_terms` + `staff_work_passes`** — `schema.sql:90-182`
- `staff` 必填:`id, staff_no(UNIQUE), preferred_name, nationality, residency_status(citizen/pr/foreigner), status`。
- `staff_employment_terms`(FK staff+entity):`employment_type, pay_type(monthly/hourly/daily), basic_salary_cents/hourly_rate_cents/daily_rate_cents(整数cents), ot_multiplier_bps(默认15000), standard_hours_per_week(默认44), cpf_status(citizen/spr_year_1/2/3_plus/exempt), sdl_exempt, effective_from`。
- `staff_work_passes`(**外籍才需**):`pass_type(wp/sp/ep), levy_type, levy_skill_tier, fixed_monthly_salary_cents, expires_at, mom_status`。

**`customers`（会员客户）** — `schema.sql:363-379`
必填:`id, display_name, source(导入用 'import'), status, marketing_consent(0/1)`。选填:`legacy_id(UNIQUE,导入幂等键=源系统会员ID), phone_e164, email, gender, birthday, home_store_id`。

**`services`（服务菜单）+ `service_categories`** — `schema.sql:396-423`
`services` 必填:`name, duration_minutes(默认60), base_price_cents(整数cents), gst_mode, commission_eligible(默认1), requires_staff_assignment(默认1), is_active`。可先建 `service_categories`(支持 `parent_id` 层级)。

**`products`（商品）** — `schema.sql:427-443`
必填:`name, base_price_cents(cents), cost_cents(cents), gst_mode, commission_eligible(默认0,注意与服务相反), track_stock(默认0), is_active`。选填 `sku(UNIQUE)`。

**`member_card_types`（卡种）+ `member_cards`（已售出的卡）** — `schema.sql`
- `member_card_types` 先建:`name, card_kind(stored_value/package/times_card), face_value_cents/sale_price_cents/bonus_value_cents(整数cents), valid_days, can_transfer/can_refund, is_active`。
- `member_cards` 后导(客户已售出的实体卡):FK `customer_id→customers` + `card_type_id→member_card_types`。

**历史 `orders / order_items / payments`（可选,客户要历史账才导)**
`orders` 字段含 `legacy_id(UNIQUE,幂等), order_no(UNIQUE), store_id, customer_id, *_cents(gross/discount/net/gst,整数cents), kind, status, transaction_at(UTC), is_refund`。⚠️ 注意把**退款/退卡类订单也带上**(`is_refund=1` 等),否则净额会被高估、对不上账。

### 2.4 标准化清洗规则（生成 INSERT 前做,源自 `MIGRATION-REPORT.md`）
- 名字归一:去 list/引号/首尾空格;`name_normalized` 去重。
- 占位符过滤:`店长/admin/0/1` 这类不是真人的不建 FK(留 `legacy_*_name`,`operator_id=NULL`)。
- 手机号 → E.164(8 位 SG 号补 `+65`)。
- 金额 → 整数 cents(源数据若是元/带小数,×100 取整)。
- 时间 SGT → UTC ISO-8601 `Z`。
- 幂等:`INSERT OR REPLACE` on `legacy_id`,可重跑不重复。

---

## 3. 客户拿什么登录 + 怎么开账号

### 3.1 登录机制（`api/src/lean/routes.ts:528-672`）
- 端点:`POST /api/auth/login`,body `{ login_name, password }`。
- **`login_name` 是任意唯一字符串**(种子里就是 `"owner"`,不是手机/邮箱;COLLATE NOCASE 大小写不敏感)。
- 密码:**PBKDF2-SHA256 / 100k 迭代 / 16字节盐**,存 `'<saltHex>:<hashHex>'`(`api/src/auth/pbkdf2.ts`)。
- 成功:发 **HS256 JWT(12h)**,`Set-Cookie salon_os_session`(HttpOnly/Secure/SameSite=Lax)。
- 防护:单账户连错 ≥10 次锁 5 分钟(429 `ACCOUNT_LOCKED`);IP+login 限流 10次/5分。失败统一 `401 INVALID_LOGIN`(防枚举)。

### 3.2 角色与门店权限
- 角色在 **`user_roles.role`**:`owner / area_manager / store_manager / cashier / staff / payroll_admin / accountant`(带 `scope_type` group/entity/store)。`owner` 是全局门店角色,不受 store 限制。
- 门店级权限在 **`user_store_access`**:每行 `(user_id, store_id)`,`access_level(read/write/manage)` + 布尔位 `can_pos / can_manage_appointments / can_manage_staff / can_view_reports / can_run_payroll`。

### 3.3 给客户开"老板账号"——两条路
**路 A · 直接写库(最稳,推荐用于 onboarding)** — 照 `seed.lean.sql:40-79` 插三类行:
1. `users` 一行:`login_name`(客户自选,如手机或 `<brand>_boss`)、`display_name`、`password_hash = PBKDF2(临时密码)`、`status='active'`、`password_changed_at=NULL`。
2. `user_roles` 一行:`role='owner', scope_type='group'`。
3. `user_store_access` 每个门店一行:`access_level='manage'`,5 个布尔位全 `1`。

**路 B · 走 admin API**(`POST /api/users`,owner-only) — 不传 `password` 时自动发 18 位随机临时密码,响应返回 `temporary_password` 明文。
- ⚠️ **`POST /api/users` 只写 `users + user_roles`,不写 `user_store_access`** —— API 建的非 owner 用户**没有门店 scope**,必须再手动补 `user_store_access` 行(当前无该写入端点,只能直接写库)。

### 3.4 首登改密(务必走运营流程补强）
- 登录响应带 `must_change_password = !password_changed_at`(种子账号首登为 `true`)。
- 改密端点:`POST /api/auth/change-password`,body `{ current_password, new_password, confirm_password }`。密码策略:≥10 位、不在弱密码黑名单(`000000/123456/password/…`)、不含 `login_name`、4 类字符里满足 ≥3 类。
- ⚠️ **"强制"是软约束**:服务端登录成功后仍直接发 12h 全权限 token,**不会**把首登限制成只读(代码里有 `purpose=password-change` 短时只读 token 的设计注释,但未实现)。
  → **运营 SOP 上必须要求**:把临时密码**带外**(电话/当面)给客户,客户**首次登录立即改密**;实施方在交付前自查 `password_changed_at` 已写入。绝不能把 `000000` 之类带进生产(这是审计里点名的上线 blocker)。

---

## 4. 怎么写进库（执行步骤）

```bash
# [0] 建库 + 种子（lean 表）—— 唯一面向 lean 的官方入库链
pnpm -C api d1:apply:lean            # = bash db/apply-lean-remote.sh
#   内部:wrangler d1 execute sg --remote --file=schema.sql   (建 51 张 lean 表, CREATE IF NOT EXISTS, 非破坏)
#         wrangler d1 execute sg --remote --file=seed.lean.sql (bootstrap 种子)
#   本地先验证可:  sqlite3 :memory: < docs/lean-os/schema.sql

# [1] 生成 lean INSERT：客户源数据 → 按 schema-alignment.md 映射成灌【lean 表】的 SQL
#     幂等键 legacy_id，INSERT OR REPLACE；参考 seed_data.py 的 chunk 生成与清洗规则，但表名改成 orders/customers/staff…

# [2] 本地空库校验（上远程前必做）
sqlite3 /tmp/check.db < docs/lean-os/schema.sql
sqlite3 /tmp/check.db < your_inserts.sql        # 跑通 FK/CHECK 再上

# [3] 灌远程库
#   小量：
wrangler d1 execute <db> --remote --file=your_inserts.sql
#   大量历史订单：分 chunk 串行（D1 硬限：单 /query 38s CPU、long-running import 拦并发；
#   茂日 537k 单当年只成功 137k）→ 按 30_orders 思路分块 + INSERT OR REPLACE 可断点续跑
#   （参考 migration/transform/apply_orders.sh 串行 或 apply_http.py 直连 CF /d1/.../query）

# [4] 对账验证（用 lean 版查询，不是 verify.py 的 legacy 版）
#   schema-alignment.md「Verification Queries」：
#   - COUNT(stores active / staff / customers / orders / order_items / payments) 与源系统比对
#   - 负值检查：orders total/paid/balance_due < 0 应为 0 行
#   - 平账：order_items SUM(net+gst) 异常检查
#   - card_transactions 余额非负
```

> ⚠️ `apply_orders.sh` / `verify.py` 现状直接跑会**写/查 legacy 旧表**,onboarding 前必须把表名改成 lean 表。

---

## 5. 关键护栏 / 已知坑（实施前逐条确认）

- ⚠️ **迁移管线灌旧表**:`migration/transform/*` 目标是 `cst_/txn_/emp_/org_/fin_` 旧表;onboarding 必须改写到 lean 表(映射见 `schema-alignment.md`)。
- ⚠️ **种子占位实体要替换**:`ent_main`(UEN=TBD)、`store_hq`(postal=000000)是占位,必须用客户真实实体/门店覆盖。
- ⚠️ **首登改密是软约束**:代码不强制,靠运营流程补(带外发密码 + 客户立即改 + 自查 `password_changed_at`)。
- ⚠️ **`POST /api/users` 不写门店权限**:API 建号后要手动补 `user_store_access`。
- ⚠️ **`payroll_rule_versions` 种子来源未见**:上工资/CPF/SDL 前要单独灌入并版本化(`待确认`)。
- ⚠️ **D1 批量导入限**:大批量必须分 chunk + 串行 + 幂等续跑。
- ⚠️ **历史订单别漏退款类**:否则净额高估、对不上账。

---

## 6. （附）将来"一客户一库"怎么改

当前单库单组。若改成每个客户独立一库:
1. 每租户 `wrangler d1 create <tenant>` 后 apply `schema.sql + seed.lean.sql`;`apply-lean-remote.sh` 里硬编码的 `execute sg` 要参数化成按租户的 `database_name/id`。
2. `api/wrangler.toml` 单一 `[[d1_databases]] binding=DB` 要改成按租户选库(运行时绑定 / 多 toml)。
3. **本地 SQLite 路线**(适合一客户一库 / 离线 / 自托管):`sqlite3 <tenant>.db < docs/lean-os/schema.sql` 直接建库,失去 D1 托管但延迟更低、数据本地(对 SG 美业是 PDPA 卖点)。
4. 幂等/对账逻辑(`legacy_id` UNIQUE、verify 查询)与库无关,可复用。
5. ⚠️ per-tenant 选库逻辑**当前代码未实现**,属待开发。

---

*本 SOP 基于真实代码核对生成。表结构变更时,以 `api/db/schema.sql` 为权威,同步更新本文。*
