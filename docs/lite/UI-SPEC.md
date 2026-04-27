# Salon OS Lite — UI Spec

> 每个页面的详细规格：按钮、输入、modal、表格、调用的 API。
> 姐妹 doc：[DESIGN.md](./DESIGN.md) · [API-CONTRACT.md](./API-CONTRACT.md)

**图例**：
- 🟣 Boss / 🟢 Finance / 🟡 Manager / 🔵 Staff
- **[主按钮]** = primary CTA（蓝色）；**[次按钮]** = secondary（灰）；**[危险]** = destructive（红）

---

## 1. `/login` — 登录（无需登录）

**布局**：居中卡片 / logo / 标题 "Salon OS"

**输入**：
- Input `login_name` — 用户名（必填，autofocus）
- Input `password` — 密码（必填，type=password）
- Checkbox "记住我"（Auth.js session extended）

**按钮**：
- **[登录]** → `POST /auth/login` → 成功跳 `/dashboard`（或 `/change-password` if must_change）
- [忘记密码？] — 无动作，toast "请联系 boss 或 jingli 重置"

**错误态**：
- 用户名不存在 / 密码错：红色 alert "用户名或密码错误"（统一文案防撞库）
- 锁定：alert "账户已锁定 15 分钟，请稍后再试"

**调用**：`POST /auth/login` (Auth.js)

---

## 2. `/change-password` — 强制改密码

**布局**：居中卡片；显示 "{name}，首次登录需设置新密码"

**输入**：
- Input `current_password` (password) — 旧密码（初次登录是 `000000`）
- Input `new_password` (password) — ≥ 8 字符，含字母+数字
- Input `confirm_password` (password)

**按钮**：
- **[确认修改]** → `POST /auth/change-password` → 成功跳 `/dashboard`
- [退出登录] → clear session → `/login`

**校验**：
- new ≠ current
- new === confirm
- new ≥ 8 字符
- 至少 1 字母 + 1 数字

**调用**：`POST /auth/change-password`

---

## 3. `/403` — 权限不足

**布局**：居中大图标 + 说明

**内容**：
- Icon: shield-alert 大号
- Title: "权限不足"
- Subtitle: "此页面需要 {permission_key} 权限。你的角色是 {role}。"
- (from URL query `?reason=xxx&from=/foo`)

**按钮**：
- **[返回上一页]** → `history.back()`
- [返回首页] → `/dashboard`
- [退出登录] → `/login`

---

## 4. `/dashboard` — 首页（role-aware）

### 4A. 🟣 Boss / 🟢 Finance 版

**顶部 4 KPI 卡**（全部可点 → 对应 report）：
- 卡 1：今日营收 — "$12,345.67" + 环比昨日 "+8.2%" — click → `/reports/revenue?period=today`
- 卡 2：今日订单数 — "42" + "较昨日 +5"
- 卡 3：今日新客 — "3"
- 卡 4：本月累计营收 — "$356,789"

**主区 Chart**：近 30 日营收趋势（Recharts line）
- X: 日期；Y: SGD
- Tooltip: 日期 + 营收 + 订单数

**右侧面板**：各店今日对比（table，11 rows）
- 店名 / 今日营收 / 订单数 / avg ticket
- Sort column click

**按钮**：
- 顶栏 store picker（已有）
- **[查看完整报表]** → `/reports/revenue`
- [导出今日报表 CSV] → download

**调用**：`GET /api/stats/overview?date=today`, `GET /api/stats/trend?days=30`, `GET /api/stats/by-store?date=today`

---

### 4B. 🟡 Manager 版（硬绑自己店）

**顶部 3 KPI 卡**：
- 今日本店营收
- 今日本店订单数
- 本月本店新客

**主区**：本店今日员工业绩 top 5（table）
- 员工 / 订单数 / 销售额 / 佣金

**按钮**：
- **[去收银]** → `/cashier`
- [查看订单] → `/orders`
- [本店报表] → `/reports/revenue`

**调用**：同 4A 但 rbac 强制 scope = 本店

---

### 4C. 🔵 Staff 版（StaffHome，已在现项目做过）

**顶部**：greeting "早上好，{name}" + "今天是 {date}"

**快捷卡 3 个**（grid）：
- 卡 1 — 去收银（icon shopping-cart）→ `/cashier`
- 卡 2 — 上下班打卡（icon clock）→ `/me/clock`
- 卡 3 — 我的信息（icon user）→ `/me`

**今日摘要小卡**：
- 今日我服务了 X 位客户
- 今日我的佣金 $Y

**调用**：`GET /api/me/today-stats`

---

## 5. `/cashier` — 收银工作台 🟣🟡🔵

**顶栏**：store picker（boss 可切）/ 当前 cashier name

**主布局**：2 栏（左 60% 客户+购物车；右 40% 支付+汇总）

### 5.1 左栏 — 客户 + 购物车

**客户区**（顶部卡片）：
- 未选：显示 "[搜客户]" **[走单散客]** 两个按钮
- 已选：显示 {avatar} {name} · {phone} · 卡余额 ${paid + gift} · 最近 {n} 单
  - **[换客户]** / **[清空]**

**客户搜索 modal**：
- Input: 手机号 / 姓名 / 卡号（任一搜）
- 结果列表（10 条）
- 每条：name / phone / 主店 / 卡余额 · [选择]
- 底部按钮：**[新建会员]** → 切 "新建会员 modal"

**新建会员 modal**：
- Form: name（必填）/ phone（必填 / 唯一）/ gender / birthday / 主店 / 备注
- **[保存并选入]** → `POST /api/members` → 自动选为当前

**购物车 table**：
| 商品 | 类型 | 数量 | 单价 | 折扣 | 小计 | stylist | 佣金 | — |
|---|---|---|---|---|---|---|---|---|
| ... | ... | [−][+] | ... | [改] | ... | [select] | auto | **[× 删除]** |

**购物车按钮**（下方一排）：
- **[加服务/商品]** → 商品搜索 modal
- [加优惠券] → coupon 选择 modal（products.kind='coupon'）
- [加手工费] → 小 modal：名称 + 金额
- [清空购物车] →（危险） 确认再清

**商品搜索 modal**：
- Tabs: 服务 / 零售 / 套餐 / 优惠券
- Search input
- 列表：name / list_price / 库存（retail）/ [加入]
- 加入时弹小 form：数量 + stylist（从本店员工 select）

---

### 5.2 右栏 — 支付 + 汇总

**汇总区**（GST 率从 `entities.gst_rate_bp` basis points 读，例 `700` bp = seven percent，`900` bp = nine percent）：
```
小计:                         $150.00
折扣:                          -$15.00  [申请折扣]
GST ({entity.gst_rate_bp/100}%): +$9.45
-------------------------------------
应付:                         $144.45
```

**[申请折扣]** → discount modal（走独立的 `discount_approvals` 表，**不是** orders 上的 inline 列）：
- 输入：% 或 绝对金额（cents）
- 输入：原因（textarea）
- 按钮 **[提交申请]** → `POST /api/discount-approvals`
  - Server 创建一条 `discount_approvals` 行：`status='pending'`，`routed_to_role`（依据公司策略默认 `manager`，大额自动升 `boss`），`requested_by` = 当前 user，`store_id` = 收银当班店，`pct` 或 `discount_cents` 二选一填，返回 `{ id }`
- 页面显示 "等待 {routed_to_role} 批准" loading + 每 3s 轮询 `GET /api/discount-approvals/{id}`
  - 返回 `status='approved'` → 汇总 GST 和应付重算，`discount_approval_id` 带入后续 `POST /api/orders`
  - 返回 `status='rejected'` → toast 显示 `rejection_note`，折扣自动清零可重新申请
- 审批员（manager/finance/boss）侧：`/discount-approvals` inbox 页（后续 Phase 2 页面）或 push 通知，批准 `PATCH /api/discount-approvals/{id}` body `{ decision: 'approve'|'reject', rejection_note? }`

**支付方式区**：
- Section "支付方式":
  - 列表（多条，sum 必须 = 应付）
  - 每条: 方式 select / 金额 / reference / [× 删]
  - **[+ 加支付方式]** → modal 选支付方式 + 输金额 + reference
- Section "会员卡扣款":
  - 列表: 卡 select (客户所有 active cards) / paid 或 gift / 金额
  - **[+ 用会员卡付]** → modal

**提交区**（底部固定）：
- 信息: "[如果 discount pending] 需等批准后提交"
- **[提交订单]**（大，primary）→ `POST /api/orders` → 成功后弹打印 modal
- [暂存草稿] → status='draft'
- [重置]（危险）→ 确认清空

**打印 modal**（提交成功后）：
- 预览小票 HTML
- **[打印]** → 调用 window.print() 或下载 PDF from R2
- **[完成]** → 清空 & 开始下一单

**调用**：
- `GET /api/members/search?q=...`
- `POST /api/members` (new member)
- `GET /api/products/search?kind=...`
- `GET /api/members/{id}/cards` (卡余额)
- `POST /api/discount-approvals`
- `GET /api/discount-approvals/{id}` (polling)
- `POST /api/orders` (提交)
- `GET /api/orders/{sn}/receipt.pdf` (from R2)

---

## 6. `/orders` — 订单列表 🟣🟢🟡🔵

**顶栏筛选器**（保留在 URL params，刷新不丢）：
- 店选（boss/finance 可选 store-picker，manager/staff 硬绑）
- 日期范围 picker（默认今天；preset 按钮：今天 / 昨天 / 本周 / 本月）
- 状态 select：全部 / 已过账 / 草稿 / 已作废
- 订单类型 select：全部 / consume / topup / open_card / refund / package / voucher
- 收银员 select（本店员工）
- 搜索框：订单号 / 客户姓名 / 客户手机

**顶栏按钮**：
- **[去收银]** → `/cashier`（快捷回去）
- [导出 CSV]（manager+；staff 无）→ 下载当前筛选结果
- [重置筛选] → 清空 params

**Table**：
| 订单号 | 日期时间 | 店 | 类型 | 客户 | 收银员 | 净额 | 状态 | 操作 |
|---|---|---|---|---|---|---|---|---|
| X202604... | 04-23 10:15 | Callista | 消费 | 林美玲 | joe | $128.00 | ✅已过账 | **[查看]** |

- 订单号 column click → `/orders/{sn}`
- 客户 column click → `/members/{id}`
- 退款订单行标红底
- 草稿订单标黄底

**底部**：分页（prev / next / page size 20/50/100）+ 总数 "共 X 单"

**调用**：`GET /api/orders?storeId=&from=&to=&status=&kind=&cashier=&q=&page=&size=`

---

## 7. `/orders/[sn]` — 订单详情 🟣🟢🟡🔵

**Header**：
- Title: "订单 {sn}" + 状态 badge
- **[← 返回列表]**

**主 info 卡**：
- 日期时间 / 类型 / 状态 / 店 / 收银员 / 操作员
- 客户（link → `/members/{id}`；null = 散客）
- 如果是退款：`refund_of` link → 原单
- 如果有折扣审批：审批人 + 时间 + 原因

**Line items table**：
| 商品 | 类型 | qty | 单价 | 行折扣 | 小计 | stylist | 佣金 |

**Payments 列表**：
| 支付方式 | 金额 | reference | 会员卡 | 扣款类型 |

**Totals**：
```
小计:     $150
折扣:     -$15
GST:      +$9.45
---
应付:     $144.45
已付:     $144.45  ✅
```

**Actions 右上**：
- **[退款]**（🟣🟡；🔵 无；🟢 无）→ modal
  - 单选：全额退 / 部分退（按 line item 勾选）
  - 原因必填
  - **[提交退款]** → `POST /api/orders/{sn}/refund` → 生成 refund 单 + 链到此单
- [作废订单]（🟣 only，仅当日且未退款）→ 确认框 → `POST /api/orders/{sn}/void`
- **[打印小票]**（all）→ R2 get or regenerate
- [导出 JSON]（debug；all）

**Audit log 折叠区**（底部）：
- 创建 / 修改 / 退款 / 作废事件

**调用**：
- `GET /api/orders/{sn}`
- `POST /api/orders/{sn}/refund`
- `POST /api/orders/{sn}/void`

---

## 8. `/members` — 会员列表 🟣🟢🟡🔵

**顶栏筛选**：
- 搜索（name/phone/card sn，debounce 300ms）
- 状态 select：全部 / active / inactive / blocked
- 主店 select（boss/finance；其他硬绑）

**顶栏按钮**：
- **[新建会员]**（🟣🟡）→ `/members/new`
- [导出 CSV]（🟣🟢🟡）

**Table**：
| 姓名 | 手机 | 性别 | 生日 | 主店 | 消费次数 | 最后消费 | 状态 | — |
|---|---|---|---|---|---|---|---|---|
| 林美玲 | +65 9xxx | F | 03/15 | Callista | 42 | 04-23 | active | **[查看]** |

Sort: 姓名 / 消费次数 / 最后消费 可 click

**Pagination**：20/50/100 per page

**调用**：`GET /api/members?storeId=&status=&q=&page=&size=`

---

## 9. `/members/[id]` — 会员详情 🟣🟢🟡🔵

**Header**：
- {avatar} {name} · {phone}
- Badge: active / inactive / blocked
- **[← 返回列表]**

**Tabs**（4 个）：

### 9.1 基础信息 tab

**Form**（🟣🟡 可编辑；🟢🔵 只读）：
- name / phone / email / gender / birthday (+ solar/lunar radio) / 主店 select / 偏好语言 / 来源 channel / 备注 textarea

**按钮**：
- **[保存修改]** → `PATCH /api/members/{id}`
- [封禁 / 解封]（🟣 only）→ 确认 → `PATCH /api/members/{id}/status`
- [重置所有卡余额]（🟣 only，危险）→ 二次确认

### 9.2 卡余额 tab

**Table**：
| 卡类型 | 余额(real) | 余额(gift) | points | 状态 | 发卡店 | 发卡日 | 过期 | 操作 |

- **[开新卡]**（🟣🟡）→ 跳 `/cashier?action=open_card&customer_id={id}`
- [调整余额]（🟣 only，每行）→ modal：加/减 amount + 原因（强制 audit_log）

### 9.3 订单历史 tab

**Table**（默认 20 条）：
| 订单号 | 日期 | 类型 | 店 | 金额 | 状态 |
- 行 click → `/orders/{sn}`
- Filter: 日期范围 / 类型

### 9.4 备注 tab

- Textarea（长），显示历史编辑人 + 时间
- **[保存]**

**调用**：
- `GET /api/members/{id}`
- `GET /api/members/{id}/cards`
- `GET /api/members/{id}/orders?page=&size=`
- `PATCH /api/members/{id}`

---

## 10. `/members/new` — 新建会员 🟣🟡

**Form**（同 9.1，空）：
- name (必) / phone (必 / 唯一) / email / gender / birthday / 主店 / 偏好语言 / 备注

**按钮**：
- **[保存]** → `POST /api/members` → 成功跳 `/members/{new_id}`
- [保存并开卡] → `POST /api/members` → `/cashier?action=open_card&customer_id={new_id}`
- [取消] → `/members`

**校验**：phone 必须 E.164 格式；phone 已存在 → 提示 "已存在，去 [{existing.name}] 会员资料"

---

## 11. `/employees` — 员工列表 🟣🟢🟡

**顶栏筛选**：
- 搜索（name / phone）
- 主店 select（boss/finance；manager 硬绑）
- post select：全部 / 经理 / 发型师 / 学徒 / 收银
- 状态：全部 / active / resigned

**顶栏按钮**：
- **[添加员工]**（🟣 only）→ modal（inline，不跳页）
- [导出 CSV]

**Table**：
| 姓名 | 手机 | 职位 | 主店 | 入职日 | 佣金率 | 本月业绩 | 状态 | — |
- 姓名 click → `/employees/{id}`

**调用**：`GET /api/employees?storeId=&post=&status=&q=&page=`

---

## 12. `/employees/[id]` — 员工详情 🟣🟢🟡

**Header**：{name} · {post} · {store}

**Tabs**（3 个）：

### 12.1 基础信息

**Form**（🟣 可编辑；🟢🟡 只读）：
- display_name / phone / post / 国籍 (SGP/MYS/CHN/other) / work_pass (citizen/PR/WP/SP/EP) / 主店 / 入职日 / 离职日 / 佣金 bp (basis points) / 基本工资 cents

**按钮**：
- **[保存]** → `PATCH /api/employees/{id}`
- [标记离职]（🟣）→ 设 `status='resigned'` + `termination_date`
- [登录账号]（🟣）→ 跳 `/settings/users?employee_id={id}` 建 sys_users 行

### 12.2 本月业绩

**KPI 卡**：订单数 / 销售额 / 佣金 / avg ticket
**Chart**：近 6 个月月度业绩

### 12.3 历史

**Timeline**（从 audit_log）：
- 2025-06-01 入职，home_store=Callista
- 2025-11-15 转店 Callista → Cleo
- 2026-04-23 加薪 / 调佣金率

**调用**：
- `GET /api/employees/{id}`
- `GET /api/employees/{id}/stats?month=`
- `GET /api/employees/{id}/history`

---

## 13. `/reports/revenue` — 收入报表 🟣🟢🟡

**顶栏筛选**：
- 店选（boss/finance；manager 硬绑）
- 日期范围（preset: 今天 / 昨天 / 本周 / 本月 / 上月 / 自定义）
- 分组 select：**day / month / store / service / payment_method / staff / topup**

**顶栏按钮**：
- [导出 CSV]
- [导出 Excel]（optional）
- Toggle "含退款"（默认 off）

**主图**：Recharts stacked bar chart
- X: 分组维度（day = 日期, store = 店名, service = 商品 name）
- Y: net cents (SGD)
- Color by type (consume / topup / package)

**汇总卡**（图下方）：
- 总营收 / 总订单数 / avg ticket / 退款金额

**明细 Table**：
| 分组 | 订单数 | 净额 | 消费 | 充值 | 套餐 | avg ticket |

**调用**：`GET /api/reports/revenue?storeId=&from=&to=&groupBy=`

---

## 14. `/reports/staff` — 员工业绩 🟣🟢🟡🔵

**顶栏筛选**：
- 店选（boss/finance；manager 硬绑；staff 自动只看自己）
- 日期范围
- 排序：按销售额 / 佣金 / 订单数

**Table（排名）**：
| 排名 | 员工 | 订单数 | 销售额 | 佣金 | avg ticket |
- 员工 column click → `/employees/{id}`

**导出 CSV 按钮**

**Tab 切换**（🟣🟢🟡 可切；🔵 只看 performance）：
- 业绩 / 佣金明细 / 出勤

**佣金明细 tab**：
- 每员工展开 → line item 明细

**出勤 tab**：
- 每员工 clock-in/out 次数 + 总工时

**调用**：`GET /api/reports/staff/{performance|commission|attendance}?storeId=&from=&to=`

---

## 15. `/reports/pnl` — 店铺 P&L 🟣🟢🟡

**顶栏**：
- Month select（默认本月）
- 店选 / 或 "全部店合并"

**主卡**（大数字）：
```
本月 P&L: +$45,678
——————————————
营收:      +$356,789
  消费:    +$280k
  充值:    +$70k
  套餐:    +$6.8k
COGS:      -$25,000
人工成本:  -$230,000
  基本工资 -$180k
  佣金     -$45k
  FWL      -$5k
净利:       $+45,678
```

**Chart**：近 12 月 P&L trend (Recharts line, 2 series: revenue + net profit)

**Table 对比**（店 × P&L 维度 matrix）

**调用**：`GET /api/reports/pnl?storeId=&month=`

---

## 16. `/reports/gst` — GST 月报 🟣🟢

**顶栏**：
- Month select
- Entity select（单选 / 全部 7 entities）

**GST rate 来源**（**不硬编码**）：
- 主 rate 读 `entities.gst_rate_bp`（basis points；当前 `700` bp = seven percent；2027/01/01 IRAS 上调到 `900` bp = nine percent 前，boss 在 `/settings/entities` 改一行即生效）
- 历史月份查 `entity_gst_history` 表，按 `effective_from <= month_start < effective_to` 匹配。cross-rate 月份（例如 Dec 2026 跨到 Jan 2027）需按天拆 + sum
- 展示层显示的 `{gst_rate_display}` 永远来自 entity / history lookup；页面**不得**把任何百分号数字字面量写死在 JSX / 模板里

**主卡**（百分号是变量）：
```
Output tax ({gst_rate_display} 销售):  $10,000
Input tax (进项):                      -$1,500
————————————————————————————
应缴 GST:                               $8,500
```

**按钮**：
- [导出 GST F5 CSV]（Singapore IRAS 格式，内部按 rate 分段 sum）
- [编辑 Input tax] (🟣 only) → modal 手工输入进项

**明细 table**：每笔销售的 GST 分解，列包括 `gst_rate_bp`（审计可回溯 rate）

**调用**：`GET /api/reports/gst?entityId=&month=`（响应 body 带 `rate_segments: [{from, to, gst_rate_bp, output_cents, input_cents}]` 支持 cross-rate 月份）

---

## 17. `/reports/cpf` — 员工 CPF 🟣🟢

**顶栏**：Month select / Entity select

**Table**：
| 员工 | 国籍 | 工签 | 基本工资 | 佣金 | 应发 | CPF(雇主) | CPF(员工) | FWL | 净发 |

**按钮**：
- [导出 CPF submission CSV]（IRAS / CPF Board 格式）

**调用**：`GET /api/reports/cpf?entityId=&month=`

---

## 18-23. `/settings/*` — 配置面板 🟣🟢

所有 settings 页面用 **refine.dev 自动生成 CRUD**，统一 pattern：

### 18. `/settings/entities` — 法人
Table: name / UEN / GST reg / 状态
Buttons per row: [编辑] / [归档]
Top: [+ 新建]

### 19. `/settings/stores` — 门店
Table: name / entity / address / phone / 状态
Top: [+ 新建]

### 20. `/settings/products` — 服务+零售产品
Table: name / kind (service/retail/package/coupon/gift) / list_price / 佣金 bp / status
Filter: kind
Top: [+ 新建]

### 21. `/settings/payment-methods` — 支付方式
Table: name / kind (cash/card/PayNow/ezlink) / MDR% / status
Top: [+ 新建]

### 22. `/settings/card-types` — 卡类型
Table: name / 加赠 % / 最低充值 / status
Top: [+ 新建]

### 23. `/settings/users` — 用户与角色
Table: login_name / 对应 employee / roles (badge list) / status
Per row: [改密 reset → 000000] / [改角色] / [冻结]
Top: [+ 新建]

**所有 settings 通用**：
- Search / Filter / Pagination 由 refine 自动提供
- Create / Edit modal form 自动生成
- Delete = set status='archived'（soft delete，符合 "never delete" 原则）

---

## 24. `/me` — 我的 🔵

**顶部**：avatar + name + post + store

**Tabs**（3 个）：

### 24.1 今天

- 上班时间（from clock-in）
- 已服务客户 n 位
- 今天佣金 $X
- 我今天的 order items 列表

### 24.2 本月

- 订单数 / 销售额 / 佣金
- 出勤天数
- Chart: 本月每日业绩 trend

### 24.3 个人信息

- 只读: name / phone / post / 主店 / 国籍 / 入职日 / 佣金 bp
- 可改: 备用联系电话（contingency）
- **[修改密码]** → `/change-password`

**按钮**：
- **[去打卡]** → `/me/clock`

**调用**：
- `GET /api/me`
- `GET /api/me/today`
- `GET /api/me/month?month=`

---

## 25. `/me/clock` — 打卡 🔵🟡（经理也可）

**布局**：居中大按钮

**状态**：
- 未打卡：显示 "今天还没上班" + 大按钮 **[上班打卡]**
- 已打卡未下班：显示 "已上班 X 小时" + 大按钮 **[下班打卡]**
- 已下班：显示 "今日已下班" + 看历史 link

**点按钮**：
- GPS / IP 校验（optional）
- `POST /api/me/clock` { action: 'in' | 'out' }
- 成功 toast + 更新状态

**今日事件 list**：
```
09:15 上班
13:00 午休开始
13:45 午休结束
18:30 下班（预计）
```

**调用**：`POST /api/me/clock`, `GET /api/me/clock/today`

---

## 按钮 / Action 总览（各页合计）

| 页面 | 主按钮 | 次按钮 | 危险按钮 | 总计 |
|---|---|---|---|---|
| /login | 登录 | 忘记密码 | — | 2 |
| /change-password | 确认修改 | 退出 | — | 2 |
| /403 | 返回上一页 | 返回首页 + 退出 | — | 3 |
| /dashboard (Boss) | 查看完整报表 | 导出 CSV | — | 2 |
| /dashboard (Staff) | 去收银 / 去打卡 / 我的 | — | — | 3 |
| /cashier | 提交订单 | 加服务 / 加优惠券 / 搜客户 / 申请折扣 / 加支付 / 打印 / 暂存 / 会员卡付 | 清空购物车 | ~12 |
| /orders | 去收银 | 导出 / 重置 | — | 3 |
| /orders/[sn] | 打印小票 | 退款 / 导出 | 作废 | 4 |
| /members | 新建会员 | 导出 | — | 2 |
| /members/[id] | 保存修改 | 开新卡 / 调整余额 | 封禁 / 重置余额 | 5 |
| /members/new | 保存 | 保存并开卡 / 取消 | — | 3 |
| /employees | 添加员工 | 导出 | — | 2 |
| /employees/[id] | 保存 | 登录账号 | 标记离职 | 3 |
| /reports/revenue | — | 导出 / 切换 groupBy | — | 2 |
| /reports/staff | — | 导出 / 切 tab | — | 2 |
| /reports/pnl | — | 切 month | — | 1 |
| /reports/gst | 导出 | 编辑 Input tax | — | 2 |
| /reports/cpf | 导出 | — | — | 1 |
| /settings/* (6 个) | + 新建 | 编辑（行） | 归档（行） | 每页 3 |
| /me | 去打卡 / 修改密码 | 切 tab | — | 2 |
| /me/clock | 上班 / 下班 | — | — | 1 |

**全站合计 按钮**：约 ~60 个（vs 当前项目 ~250 个按钮，砍 75%）

---

## API endpoints 总览

| 类别 | 数量 | 列表 |
|---|---|---|
| Auth | 3 | `/auth/login`, `/auth/logout`, `/auth/change-password` |
| Members | 5 | `/members` (GET/POST), `/members/{id}` (GET/PATCH), `/members/{id}/cards`, `/members/{id}/orders`, `/members/search` |
| Orders | 5 | `/orders` (GET/POST), `/orders/{sn}` (GET), `/orders/{sn}/refund`, `/orders/{sn}/void`, `/orders/{sn}/receipt.pdf` |
| Products | 2 | `/products` (GET), `/products/search` |
| Employees | 4 | `/employees` (GET/POST/PATCH), `/employees/{id}`, `/employees/{id}/stats`, `/employees/{id}/history` |
| Reports | 5 | `/reports/revenue`, `/reports/staff/{performance|commission|attendance}`, `/reports/pnl`, `/reports/gst`, `/reports/cpf` |
| Self (staff) | 4 | `/me`, `/me/today`, `/me/clock` (GET/POST), `/me/month` |
| Settings (refine auto) | 6 × 4 = 24 | CRUD × {entities, stores, products, payment_methods, card_types, users} |
| Stats / dashboard | 3 | `/stats/overview`, `/stats/trend`, `/stats/by-store` |
| Misc | 2 | `/health`, `/tenant/summary` |
| **合计** | **~55** | （vs 当前项目 ~120 endpoints） |

---

## 需要你 review 的点

1. **/cashier 退款流程**：我把它放在 `/orders/[sn]` 的"退款"按钮里，不在收银台直接退。符合老板想法吗？还是应该在 /cashier 也有"退款单号搜索 → 走退款"入口？

2. **会员列表是否需要"黑名单"过滤器**：walker 没见到这需求，要不要？

3. **员工"佣金明细"展开粒度**：按单展开 vs 按日 vs 按月？

4. **GST Input tax 录入方式**：手工填 vs 导入 PDF/图片发票做 OCR（那是另一个 Phase）？

5. **打卡**：要 GPS / IP 校验吗？还是纯 click？

6. **/settings/users 重置密码流程**：直接重置成 000000 强制改密？还是发邮件 link？

7. **导出 CSV 权限**：现在我默认 manager+ 都能导出。boss 想不想限制只 finance / boss 能导出敏感数据？
