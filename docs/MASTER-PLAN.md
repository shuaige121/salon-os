# Salon OS · Master Plan

> **Single source of truth**。所有决策在这里 · 其他文档引用这份。
> Last updated: 2026-04-22

---

## §1 项目身份

| 项 | 值 |
|---|---|
| Owner | Joe Chow (non-technical · ESTJ decision-maker) |
| 业务 | SG 美业连锁 17 店 / 6 品牌（Dan Hana · Callista · Cleo · Style · new gen · BB Studio）/ 10 Pte Ltd 法人 |
| 替代 | 中国 SaaS 茂日软件 Pro (mrrjvip.com) |
| 初始 tenant | Dan Hana Group · 未来白标给 mrrj 客户 |
| 存量 | 35,172 会员 · $2.5M 合同负债 · 38+ 员工 · 116+ 卡 |
| 时间 | 8-10 周 MVP → UAT → 全面 cutover |

---

## §2 前端框架（定稿）

### 技术栈
| 层 | 选择 | 版本 |
|---|---|---|
| Framework | **Next.js 15 App Router** | 15.1+ |
| Build for CF | **@opennextjs/cloudflare** | 1.19+ |
| Runtime | **CF Workers** (edge) | - |
| Language | TypeScript strict | 5.6+ |
| Styling | **Tailwind CSS 4** | 4.0 |
| UI Components | **shadcn/ui**（基于 Radix UI）| latest |
| i18n | **next-intl** | 3.x |
| PWA | next-pwa + Workbox | - |
| Forms | react-hook-form + zod | - |
| Data Fetch | SWR (client) · fetch (server) | - |
| Charts | **Tremor** + Recharts（仪表盘）| - |
| WebAuthn | `@simplewebauthn/browser` | - |
| Date | date-fns + date-fns-tz (SGT) | - |

### 代码共享
```
salon-os/
├── api/              Hono Worker (backend)
├── web/              Next.js PWA (all frontends)
│   └── src/app/[locale]/
│       ├── (web)/         桌面/平板 Web 端（店内 POS · 老板看板）
│       ├── (mobile)/      员工手机 PWA（/m/*）
│       └── (public)/      客户无账号入口（magic link / 投诉）
└── shared/           共享 TS types（domain models）
```

**一份代码 · 三个端**。按 route group + layout 分。

---

## §3 分几个端

**4 个端 · 共享一份 Next.js 代码库**：

### 端 1 · Web 主端（店内电脑 / 平板）
- URL: `salon-os.leonardchow.work/`
- 用户：店长 / 财务 / 老板 · POS 主战场
- Viewport：1024px+ 桌面优先 · iPad 3:4 也完美
- 登录：账号密码（未来加 WebAuthn）
- 主要功能：POS 录单 / 会员管理 / 员工 / 报表 / 设置

### 端 2 · 员工手机 PWA
- URL: `salon-os.leonardchow.work/m`（mobile route group）
- 用户：barber / stylist / 助理
- Viewport：**iPhone SE 375×667 优先** · Android 全系
- 登录：账号 + WebAuthn（Face ID / Fingerprint）
- 主要功能：
  - 打卡（QR 扫 + GPS）
  - 每笔交易 Face ID 签
  - 看自己薪水单
  - 看自己 commission 进度
  - 通过系统跟客户聊 WhatsApp（不见客户手机）
  - 提异议
- 安装：点 `添加到主屏幕` · 像原生 app

### 端 3 · 老板/管理手机 PWA
- 同端 1 代码 · 响应式切换移动版布局
- 额外：推送通知（新投诉 / 日结待签 / UAT bug alert）
- 老板出门在外随时批日结、处理 dispute、看仪表盘

### 端 4 · 客户公开端
- URL: `salon-os.leonardchow.work/c`
- **无账号**（magic link · 手机号 OTP 或扫店内 QR 临时授权）
- 主要功能：
  - 查自己卡余额
  - 查最近消费记录
  - 提投诉（无需登录 · 填表单）
  - 接收 WhatsApp 通知自动跳转
- 使用时长极短 · 不留持久 session

---

## §4 角色 / 权限（RBAC 上下级）

### 角色层级

```
Boss（Joe, Amy）
  │
  ├── Finance（fin1, fin2）          全法人可见 · 薪资签字权
  │
  ├── Store Manager（11 店长）        本店管理 · 日结发起 · dispute 处理
  │     │
  │     └── Staff（barber / stylist / 助理）本职工作 + 自己数据
  │
Customer（客户）                    自己的卡和消费
```

### RBAC 矩阵（关键字段）

**会员资料**：

| 字段 | 员工 | 店长 | 财务 | 老板 |
|---|---|---|---|---|
| 姓名 | ⚠️ 部分 | ✅ | ✅ | ✅ |
| 手机 | ⚠️ 后 4 位 | ✅ | ✅ | ✅ |
| 生日 | ✅ | ✅ | ✅ | ✅ |
| 本月偏好 | ✅（仅自己服务过）| ✅（本店）| ✅ | ✅ |
| 历史消费明细 | ❌ | ✅ 本店 | ✅ 全部 | ✅ |
| 跨店消费 | ❌ | ❌ | ✅ | ✅ |
| LTV | ❌ | ⚠️ 只看 top 层 | ✅ | ✅ |

**员工资料**：

| 字段 | 其他员工 | 店长 | 财务 | 老板 |
|---|---|---|---|---|
| 姓名 工号 | ✅ | ✅ | ✅ | ✅ |
| 底薪 | ❌ | ⚠️ 本店 | ✅ | ✅ |
| 佣金率 | ❌ | ⚠️ 本店 | ✅ | ✅ |
| NRIC | ❌ | ❌ | ✅ | ❌（隔离）|
| 考勤 | ❌ 只看自己 | ✅ 本店 | ✅ | ✅ |
| 薪水明细 | ❌ 只看自己 | ⚠️ 本店 | ✅ | ✅ |

**WhatsApp 聊客户**（你的特别指示）：

| 动作 | 员工 | 店长 | 老板 |
|---|---|---|---|
| 通过公司 app 内聊（号隐藏）| ✅ 只聊自己服务过 | ✅ 本店全 | ✅ 全 |
| 直接跳转 WhatsApp 打电话（看号）| ❌ | ✅ | ✅ |

所有 RBAC 在**后端中间件**强制 · 前端只是 UI hide · 不依赖前端保护。

---

## §5 打卡系统（Attendance）

### 核心机制

```
员工打卡流程：
  1. 到店 · 打开 PWA · 点"打卡"
  2. POS 屏幕显示 QR（每 10 秒自动换新 · 防拍照传播）
  3. 员工手机扫 QR
  4. 系统后台同时验证：
       ✓ QR 未过期（< 10s）
       ✓ 员工设备绑定（IMEI hash 存 DB）
       ✓ GPS 100m 围栏（店地址半径内）
       ✓ WiFi 子网校验（同店网络 bonus 置信度）
  5. 不论验证结果 · 永远返回"打卡成功"（Soft enforcement）
  6. 后台存置信度分 0-100
  7. 店长日志看板：置信度 < 60 的 flagged · 店长结合 CCTV + 排班人工核
```

**为什么 soft** · 员工体验丝滑 · 防止"打不上卡"抱怨 · 真异常后台人工核。

### 扣款（已有 mrrj 逻辑沿用）
- 迟到：$1 / 分钟
- 封顶：**$60 / 月**（MOM 合规）
- 旷工：全天 base_salary × pro-rata

### 设备绑定
- 首次激活：员工扫店长 QR · 绑定设备 IMEI + WebAuthn credential
- 换机：员工端申请 · 店长批准 · 新设备注册 · 旧设备踢出
- 5 分钟冷却（防刷绑）

### 历史数据
- 从企业微信 xlsx `上下班打卡_日报_20260301-20260421.xlsx`（3404 行）初始 import
- 后续 WeCom cron（如果接得上）或 纯 QR / GPS（推荐 · 新系统不依赖 WeCom）

### 页面
- `/staff/clock-attendance` — 店长看本店全员打卡
- `/m/clock` — 员工手机打卡主入口
- `/m/my-attendance` — 员工看自己历史

---

## §6 数据库

### 产品
**Cloudflare D1**（SQLite · CF 原生 · 全 edge 生态）

**位置**：Asia-Pacific（APAC）
**硬限**：10 GB/库 · 你 17 店用到约 5 年
**成本**：5 GB 免费 · 超出 $0.75/GB · 估 $5-15/月未来年

### 钱精度处理
SQLite 无 `decimal` · 所有金额 **BIGINT cents 存**（× 100）。显示时除 100 格式化 SGD。
TS 侧用 `decimal.js` 做中间运算确保精度。

### 租户隔离
**不用 RLS**（D1 没有）· 中间件**强制** `WHERE tenant_id = ctx.tenant_id` · 没写就拒绝 query。
一个 assertion helper：`scopedQuery(ctx, sql, params)` 自动注入。

### 核心表（30+ 张）

**租户 / 组织**
```
tenants(id, name, created_at, status, billing_plan)
entities(id, tenant_id, uen, name, gst_registered, gst_effective_date,
         fiscal_year_end_month)
stores(id, tenant_id, entity_id, name, address, latitude, longitude,
       opening_hours_json, wifi_subnets_json)
```

**Identity**
```
members(id, tenant_id, full_name, mobile, mobile_e164, gender, nric_last4,
        birthday, created_at, source_store_id, labels_json,
        balance_money_meal_cents, balance_count_meal_sessions)
staff(id, tenant_id, primary_store_id, full_name,
      nric_encrypted, fin_encrypted, work_permit_type (SC|PR|WP|SPass),
      cpf_status, residency, base_salary_cents, commission_scheme_id,
      hired_at, archived_at, attendance_exempt)
users(id, tenant_id, username, password_hash, kind(boss|finance|admin|staff|customer),
      linked_staff_id, linked_customer_id, webauthn_credentials_json,
      locked_until, last_login_at)
```

**产品 / 服务 / 卡**
```
services(id, tenant_id, code, name_en, name_zh, unit_price_cents, duration_min,
         commission_basis, commission_type, vip_eligible)
service_prices_per_store(service_id, store_id, unit_price_cents_override)
card_schemes(id, tenant_id, kind(money_meal|count_meal),
             face_value_cents, sessions_count, validity_days)
cards(id, tenant_id, member_id, scheme_id, card_no, status,
      bought_at_store_id, bought_by_staff_id, issued_at, expires_at)
card_sessions_ledger(id, card_id, delta_sessions, reason, occurred_at)
```

**交易 / POS**
```
transactions(id, tenant_id, entity_id, store_id, staff_id, member_id,
             kind, amount_cents, has_gst, gst_rate, occurred_at,
             payment_method_id, mdr_cents, net_cents,
             dual_sign_status, dual_sign_deadline, journal_entry_id)
transaction_signatures(id, transaction_id, signer_type(employee|manager|customer|finance),
                       signer_staff_id, signer_customer_id,
                       webauthn_cred_id, signature_bytes,
                       challenge_hash, device_id, geolocation,
                       signed_at, ip_address, user_agent)
transaction_attachments(id, transaction_id, kind(bank_slip|receipt),
                        r2_key, uploaded_by, uploaded_at)
```

**会计 Ledger**
```
chart_of_accounts(id, tenant_id, code, name, type(A|L|E|R|X),
                  parent_id, entity_id, active)
journal_entries(id, tenant_id, entity_id, store_id, ts, description,
                actor_id, source_type, source_id, status)
journal_postings(id, entry_id, account_id, dr_cents, cr_cents, memo)
-- Check constraint: 每 entry 的 sum(dr_cents) = sum(cr_cents)
-- PRAGMA: 此表 REVOKE UPDATE/DELETE（通过 application layer assertion）
account_balances_cache(account_id, entity_id, balance_cents, last_updated_at)
```

**考勤 / 薪资**
```
attendance_records(id, staff_id, store_id, date, in_ts, out_ts,
                   late_minutes, early_leave_minutes,
                   confidence_score, source(qr|wecom|manager_adjust))
attendance_deductions(id, staff_id, date, amount_cents, reason,
                      applied_in_payroll_id)
commissions(id, tenant_id, staff_id, transaction_id, amount_cents,
            basis_cents, type, status(pending|released|voided),
            created_at, released_at, voided_at)
monthly_payroll(id, tenant_id, staff_id, month,
                base_cents, commission_released_cents, vip_bonus_cents,
                performance_bonus_cents, performance_penalty_cents,
                holiday_allowance_cents, aws_accrual_cents,
                one_off_bonus_cents, attendance_deduction_capped_cents,
                gross_cents, cpf_employee_cents, net_cents,
                cpf_employer_cents, sdl_cents, fwl_cents, total_cost_cents,
                status, journal_entry_id)
payroll_signatures(id, payroll_id, signer_type, signed_at, ...)
disputes(id, payroll_id, raised_by_staff_id, category, description,
         assigned_to_manager_id, escalated_to_boss,
         status, resolution_notes, adjustment_journal_entry_id,
         opened_at, closed_at)
```

**HR / 合规**
```
employment_contracts(id, staff_id, entity_id, template_id,
                     effective_from, effective_to, base_cents,
                     terms_json, r2_pdf_key, signed_at)
contract_templates(id, tenant_id, name, jurisdiction, content_md)
cpf_submissions(id, entity_id, month, r2_xml_key, submitted_at, receipt_no)
ir8a_submissions(id, entity_id, year, ais_status, submitted_at, receipt_no)
gst_f5_drafts(id, entity_id, quarter, revenue_cents, gst_output_cents,
              gst_input_cents, net_gst_cents, status)
```

**WhatsApp / 投诉**
```
whatsapp_conversations(id, tenant_id, member_id, assigned_staff_id,
                       wa_thread_id, status, last_msg_at)
whatsapp_messages(id, conversation_id, direction(in|out), body,
                  sender_staff_id, wa_msg_id, status, ts)
complaints(id, tenant_id, submitted_at, store_id, staff_id_target,
           customer_name, customer_mobile, category, description,
           attachments_r2_keys_json, severity(P0|P1|P2|P3),
           status(received|in_review|resolved|escalated|closed),
           assigned_to_staff_id, escalated_to_boss,
           resolution_notes, resolved_at, satisfaction_score)
```

**审计（WORM）**
```
audit_events(id, tenant_id, ts, actor_id, actor_role,
             entity_type, entity_id, action,
             before_json, after_json, request_id,
             ip_address, user_agent)
-- append-only · 7 年保留（SG Companies Act §199）
```

**库存**（如 Joe 确认做 · 待回）
```
inventory(id, tenant_id, ...)
stock_movements(...)
```

---

## §7 i18n 多语言

### 目标语言
**zh-CN（默认）· en · ms · ta**

（马来 ms · 泰米尔 ta 为 SG 四大官方 · 虽实际员工主 zh/en · 但 SG 市场品牌化要全套）

### 工作流
1. 开发中所有 strings 写 zh-CN key · 翻译 keys 汇总 `locales/zh-CN.json`
2. 批次丢给 **Sonnet 并行 agent**（每语一个）：
   - Agent A → `en.json`
   - Agent B → `ms.json`
   - Agent C → `ta.json`
3. 标注 context（"这是薪水单上的字段标签" / "这是 POS 按钮"）避免机翻偏差
4. **法律 / 合规 / 合同条款** 不走 AI · 人工复核（雇佣法 / PDPA 措辞）

### 上下文切换
- URL 里 `[locale]` segment · `/zh-CN/boss/summary` / `/en/boss/summary`
- 右上 locale switcher · cookie 记忆
- 默认：SG 本地检测手机 locale · 无法检测回落 zh-CN

---

## §8 手机适配

### 响应式断点
```
mobile:  375px  (iPhone SE)      ← 必须先做完美
md:      768px  (iPad mini)
lg:      1024px (iPad Pro)
xl:      1280px (店内桌面)
2xl:     1536px (老板大显示器)
```

### iPhone SE 优先原则
每个页面**先在 375×667 设计** · 后扩 desktop · 不反。

### PWA 安装
- Web App Manifest 配齐（icon / splash / theme color）
- Service Worker (Workbox) · 离线缓存 static assets + 最近 7 天数据
- iOS 16+ 安装后 Face ID + Web Push 可用

### 关键页面 mobile 优化
| 页面 | 移动必须 |
|---|---|
| POS 录单 | 大按钮 · tap targets 44×44pt+ · 支付方式一屏选完 |
| 员工薪水单 | 纵向滚 · 每项可点开详情 · 字体 16px+ |
| 打卡 | 一屏一键 · 相机接入流畅 |
| 客户查卡 | 超简 · 无多层级 |

---

## §9 统一风格（Design System）

### Joe 美学（从历次反馈提炼）
- **克制专业**（不花哨、不 CEO swag）
- **barber-master aesthetic**（craft 感 · 不要 K-pop MV 浮夸）
- **ESTJ 执行力**（数字清晰、决策点突出）
- **mobile-first 不花哨**（按钮大 · 文字可读）

### Color Palette（定稿）
```
Primary:    Charcoal (#1a1a1a · 黑底)
Accent:     Bronze (#8b6f47 · 克制金属 · 不是 rose gold 浪漫感)
Cream:      #f5f1e8 (柔和底)
Success:    #16a34a
Warning:    #ea580c
Danger:     #dc2626
Info:       #0ea5e9
Muted:      #6b7280 (辅助文字)
Border:     #e5e7eb
```

### Typography
```
Sans (UI body):     Inter
Serif (headings):   Cormorant Garamond（executive·精英感 · 仅 title）
CJK:                Noto Sans SC
Mono (数字/code):   JetBrains Mono
```

### Component 基础
- shadcn/ui 全套（Button · Input · Dialog · Table · Tabs · Tooltip · Toast）
- 额外封装的 domain components：
  - `MoneyDisplay`（cents → SGD 格式化）
  - `SGPhoneInput`（+65 XXXXYYYY）
  - `NRICInput`（mask + validate）
  - `DateSGT`（SGT 时区显示）
  - `StaffBadge`（姓名 + 工号 + 角色色）

### 动效
- 极简 · 只在 feedback 时用（按钮按下 scale 0.98）
- **禁用**花哨过渡 / MV 特效 / drift animation

### 图标
- Lucide icons（开源）· 线条简洁

---

## §10 其他关键决策（快速参考）

| 主题 | 决策 |
|---|---|
| 双签（dual-sign）| 每笔 tx = 员工 + 店长 · 日结 = 店长 + 会计 · WebAuthn Face ID |
| 大单 ≥ $1000 | 额外拍 bank slip 上传 R2 |
| 客户签名 ≥ $500 | 卖大卡加客户 Face ID（三签） |
| 小单 ≤ $50 walk_in | 可配员工单签（省店长压力） |
| 收单分期 | 不接 bank IPP（收单机构不给）· 不做 Atome BNPL（员工不会用）· 不做订阅卡（客户不熟）· 1:1 复刻 mrrj 现有规则 |
| MDR 谈判 | 商业事 · 不进系统 · 系统只提供流水证据 |
| WhatsApp | Meta Business Cloud API · 集团主号一个 · 员工通过 app 聊客户号隐藏 · 店长可直拨 |
| 投诉系统 | 公开表单 + QR + WA 触发 · 自动 route · P0 立推老板 · SLA 24h |
| 合规 | GST 9%（按 entity）· CPF 2026 新 rate · SDL 0.25% · FWL 按 tier · IR8A 每年 3/1 AIS · Employment Act 17 字段 payslip |
| UAT | 两系统同时跑 2-4 周 · 店员在新系统也录 · 微信群反馈 · 每日对账 · 老板口头 approve |
| 培训 | UI 位置沿用 mrrj（员工 0 培训） · 新增模块（合规 / WA / 投诉）单独 2 小时 HQ 培训种子经理 |
| Cutover | 17 店同时切（**big bang** · Joe 决定 · 不试点）· 旧 mrrj 降级只读 1 周守望 |

---

## §11 Agent 工作分工（合同）

### Phase 0 · Claude (我) 独立
- C0 · Monorepo + CF infra（KV/R2 已建 · 等 D1 id · 然后 deploy api hello world）
- C1 · Frontend foundation（Next.js + Tailwind + shadcn + 153 页面骨架 + auth mock + design tokens + i18n 框架）

### Phase 1 · 5 设计师 agent 并行（SONNET 跑 · 省 context）
- C2 · POS 收银 `/cashier` 15 页
- C3 · 会员 `/member` + WhatsApp chat + 投诉 `/complaint` 12 页
- C4 · 员工 `/staff` + 打卡 + HR 18 页
- C5 · 报表 `/report` 25 页
- C6 · 设置 `/base` + `/params` + 合规 `/compliance` 20 页

### Phase 1.5 · i18n Sonnet agent 并行
- 翻译 Agent En → `en.json`
- 翻译 Agent Ms → `ms.json`
- 翻译 Agent Ta → `ta.json`

### Phase 2 · Backend 串行
- C7 · Schema migration + seed
- C8 · Auth + WebAuthn
- C9 · POS 交易 + ledger posting
- C10 · 薪资计算 + 报表
- C11 · WhatsApp + 投诉
- C12 · HR 合规导出（CPF / IR8A / F5）

### Phase 3 · Integration
- C13 · E2E playwright + 链路验证
- C14 · Deploy + purge + smoke

### Phase 4 · UAT 运营
- 种子经理 HQ 培训
- 2-4 周 dual-run
- Daily hotfix

---

## §12 现在卡在哪

等 Joe：
1. **D1 建完把 database_id 给我** ← 当前 blocker
2. **Meta Business Suite 注册**（Step 1-2 的 FB page 分法） ← 并行可启动
3. **14 项业务小决策**（下面 §13）

我立刻能做：
- D1 id 到手 5 分钟 deploy api
- 开 C1 frontend foundation（不等 Joe 任何决策）
- Fire C2-C6 设计师 agent 并行

---

## §13 Joe 待拍（整理 · 回完即可并行爆炸式推进）

### 业务 / 产品
1. [ ] **17 店卖不卖产品**（洗发水 / 护发油 / 美甲工具 → 决定库存模块整块砍不砍）
2. [ ] MENU-PLAN.md 🟡 10 项不确定的（挂单 / 还款 / 礼品兑换 / 赠送优惠券 / 礼品管理 / 优惠券管理 / 房间手牌 / 价格策略 / 附属信息模板 / 部门职位设置）
3. [ ] 大单 bank slip 拍照阈值 $1000 合适吗
4. [ ] 小单 auto-sign 阈值 $50 合适吗
5. [ ] 客户签名（卖卡 ≥$500）开不开

### WhatsApp / Meta
6. [ ] FB Page 分几个品牌（6 个独立 / 1 个 Dan Hana 总号 / 17 店各一）
7. [ ] 商户主号 WhatsApp 用已有号还是新办 +65 号

### 投诉
8. [ ] 投诉 SLA（默认 24h · 或 12h / 48h）
9. [ ] 投诉类别 7 个够吗 · 要加哪些（等位太久 / 预约不准）

### 合规
10. [ ] 10 家 Pte Ltd 每家 **GST 注册状态**（哪些注册了哪些没）· 影响报表
11. [x] ~~外劳 FWL tier~~ → MOM 标准费率表已吸收自 `docs/BUSINESS-RULES.md`（WP $450 · SP $650 · EP $0）

### 技术
12. [x] ~~**D1 database_id**~~ → `sg` uuid `b1347651-...-f351e` · 2026-04-23
13. [ ] Supabase / Meta Business / 新 CF token 要不要 · 现阶段先跑 D1 不需
14. [ ] Bug tracker 选啥（微信群 · Notion · Linear · 你说哪个）

### 已吸收（从 mrrj-migration 归一 · 2026-04-23）
15. [x] **SGP CPF** 17% · 口径见 `docs/BUSINESS-RULES.md`
16. [x] **tenure_months** 动态实际工作月数（不再固定 36 月）
17. [x] **profit3y** 定义:service_revenue − actual_cost · 含 CNY bonus · 无双算
18. [x] **月成本公式**:默认值兜底 + 国籍分支 + FWL lookup table

---

## §14 进度快照

| 环节 | 状态 |
|---|---|
| CF KV × 2 | ✅ 建好（id 记在 api/wrangler.toml）|
| CF R2 × 3 | ✅ 建好 |
| CF D1 `sg` | ✅ 2026-04-23 APAC |
| api Worker 代码骨架 | ✅ 完成（hello world + /health）|
| api deploy | ✅ `https://api.salonosg.com/health` 200 · 2026-04-23 |
| salonosg.com (CF Registrar) | ✅ 2026-04-23 |
| web Worker 代码 | ⏳ 下一步 C1 |
| web deploy | ⏳ |
| 设计师 agent fire | ⏳ 等 C1 打底完 |
| i18n Sonnet agent | ⏳ 等 C2-C6 出字符串 |
| Database schema + migration | ⏳ 等 D1 id |
| UAT 准备 | ⏳ Phase 4 |

---

## §15 文档导航

| 文件 | 作用 |
|---|---|
| `docs/MASTER-PLAN.md` | **这份** · 单一真相源 |
| `docs/ARCHITECTURE.md`（旧于 `C:\Users\LEONARD\Desktop\salon-system\01-spec\`）| 深度技术方案（ledger / 合规 / 全表）· 本 MASTER-PLAN 是浓缩版 |
| `docs/MENU-PLAN.md`（同上路径）| 153 页面砍留清单 · 权限矩阵 |
| `contracts/C*.md` | 每个合同的详细 scope |
| `api/` | Hono Worker 后端 |
| `web/` | Next.js PWA 前端 |
| `shared/types/` | 共享 domain types |

---

*Joe 拍 §13 · 我 fire all agents · 2-4 天出骨架 app 可点击可演示*
