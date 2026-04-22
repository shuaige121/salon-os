# MRRJ (茂日) 参考 · Salon OS 对齐真相源

> **设计原则**：salon-os 不发明新抽象。数据模型、菜单结构、功能切分**对齐茂日现有实现**，以便：
> - mrrj-migration 爬回的数据**无字段映射损失**
> - 现有员工 **学习成本 ≈ 0**（菜单位置、操作流程一致）
> - cutover 阶段 **新老系统并行显示相同指标**
>
> 真相源：从 `www.mrrjvip.com` SPA bundle (`gather_web_prod/umi.e603ffa8.js`) 反向工程得到的 556 个 `/storeApp/*` API endpoint + `mrrj.leonardchow.work` dashboard HTML 解析字段。

---

## 1. 主菜单（顶导航）

来自 joe 登录 https://www.mrrjvip.com/admin/home 的实际页面：

| 茂日菜单 | 对应 salon-os 合同 | 备注 |
|---|---|---|
| **首页** | C1 foundation | dashboard · 概览卡片 + 今日业绩 |
| **报表** | C5 reports | RFM · 店 P&L · 员工利润 · 按店/月/产品类 |
| **会员** | C3 member | 会员档案 + 充值 + 次卡 + 标签 + 积分 + 投诉 |
| **员工** | C4 staff | 员工档案 + 打卡 + 提成方案 + 薪资 + 指纹 |
| **库存** | C6 inventory | 产品 + 进/销/调/盘 + 供应商 |
| **单据** | C5 bill | 消费/充值/开卡/次卡/退款/调拨/入库/出库 |
| **短信** | C8 notify | SMS + WhatsApp Business |
| **方案** | C2 scheme | 卡类型 + 次卡 + 提成 + 积分 + 优惠券 + 礼品 |
| **共享** | C9 share | 多店数据共享 + 跨店消费 |
| **设置** | C10 settings | 店铺/部门/角色/税/合规/抖音美团对接 |
| **POS 收银** ⭐ | C2 cashier | **新增** · 茂日 UI 集成在"单据→消费"下，salon-os 提到一级菜单 |

### 顶栏其它元素
- 租户切换：`切换门店/企业`（Tab: 企业 / 门店）· API: `/storeApp/store/getMyStoreList`
- 日期快捷：今日 / 昨日 / 本周 / 本月 / 其他
- 当前身份：`new gen101-企业 / joe`

---

## 2. 数据模型字段字典（从 dashboard 实测）

### 2.1 会员 (Member)

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | mrrj 内部 id |
| name | string | 姓名 |
| mobile | string | 手机号（未脱敏） |
| store | string | 归属店名 |
| balance | decimal | 卡金余额（dashboard 用 `moneyMealBalance` 同义） |
| consumeCount | int | 历史消费次数 |
| lastVisit | date | 最后消费日期 |
| daysAway | int | 距上次消费天数（衍生） |
| daysTo | int | 距下次生日天数（衍生） |
| rfmBucket | enum | Champion / Loyal / Regular / AtRisk / Lost / Dead / New / Others |

### 2.2 员工 (Employee)

| 字段 | 类型 | 说明 |
|---|---|---|
| id | string | mrrj 内部 id |
| name | string | 姓名 |
| stores | string[] | 可工作的店（多对多快照） |
| **serviceCountConsume** | int | ⭐**手工服务数** = `type='consume' AND serviceEmployee=她 AND is_refund=0 → COUNT`（不含充值/开卡/次卡销售 · 反映"做了多少手工活"） |
| serviceOrders | int | 全类型服务单数（含 topup/open_card/package_sale · `is_refund=0`） |
| serviceRevenue | decimal | 服务营收 · 已扣退款 |
| createOrders | int | 制单数（结算员身份） · 只展示不入 profit |
| createAmount | decimal | 制单金额 · 只展示不入 profit |
| refundTouches | int | 涉及退款笔数（审计预警用） |
| nationality | enum | 'SGP' \| 'MYS' \| 'CHN' \| 'other' · 驱动成本公式（见 BUSINESS-RULES） |
| monthlyBase | decimal\|null | 月底薪（null = 无薪资数据，dashboard 359 人中只 43 有） |
| levyCentsMonthly | int\|null | MOM FWL/WP/SP 月 levy (cents) · CHN 和 MYS 都有 |
| hasSalary | bool | 是否录了薪资 |
| monthlyTotalCost | decimal | 月总成本 = monthlyBase + $2000 店租 + nationality_overhead（见 BUSINESS-RULES） |
| estTotalCost3y | decimal | 3 年估算 = monthlyTotalCost × 36 |
| **profit3y** | decimal | ⭐净贡献 3 年 = **serviceRevenue − estTotalCost3y**（**不加** createAmount，防止服务+结算双算） |

### 2.3 门店 (Store)

| 字段 | 说明 |
|---|---|
| name | 店名 |
| orders | 总订单数 |
| consumeRevenue | 消费营收 |
| topupRevenue | 充值营收 |
| packageSale | 次卡销售 |
| openCard | 开卡 |
| refunds | 退款额 |
| grossRevenue | 毛营收 |
| memberCount | 会员总数 |
| memberBalance | 全员卡金余额 |
| dormantBalance | 沉睡会员的余额 |
| dormantPct | 沉睡余额占比 (%) |
| maxDay | 单日最高流水 |
| activeDays | 有单的天数（用于筛关店——"正常店每天都有单"） |
| topPayment | 主支付方式（卡金 / 现金 / ...） |

### 2.4 订单 (Order)

| 字段 | 说明 |
|---|---|
| orderSn | 单据号（如 `Z202412070001` · `Z` + `yyyymmdd` + 4 位序号） |
| type | consume / topup / package_sale / open_card / card_refund / voucher |
| paymentAmount | 实收金额 |
| paymentItem[] | 支付明细：`{name, amount}` · name ∈ {卡金, 现金, 赠送卡金, PayNow, Visa, GST, ...}（28 变体，需归一化） |
| paymentMethod | 主支付方式 |
| store | 店（id + 名字） |
| member | 会员 id（散客为 null） |
| serviceEmployeeName | 服务员工 |
| createBy | 制单人 |
| settler | 结账人（审计：createBy == settler 触发 "双人缺失" 告警） |
| orderDate | 订单日期（YYYY-MM-DD） |
| createTime | 创建时间（YYYY-MM-DD HH:MM:SS SGT） |
| extension | JSON 扩展字段（自定义） |
| audit | 0/1/2/3 · 正常/已审/作废/异常 |

### 2.5 关键衍生 / 合规字段

- `moneyMealBalance`：会员卡金余额（总负债 = Σ = $2,507,256 当前）
- `chain_money_meal`：充值模板（赠送卡金按模板配比）
- GST = paymentAmount × 9 / 109（SG tax-inclusive）
- 提成：6% 会员消费/充值/次卡 · 10% 散客（见 `MASTER-PLAN §10`）

---

## 3. 业务模块 → API endpoint 映射（按模块）

完整 556 条清单在 **[`MRRJ-ENDPOINTS-RAW.md`](./MRRJ-ENDPOINTS-RAW.md)**。下面是高阶分组：

| 模块前缀 | 方法数 | 对应 salon-os | 代表方法 |
|---|---|---|---|
| `/appointment*` (5 组) | 23 | C7 appointment | `/appointmentManage/appointmentBoard` |
| `/bill` | 9 | C5 bill | `pageInboundBill` / `pageOutboundBill` |
| `/channel` | 6 | C10 channel | `/channel/page` |
| `/check*` (2 组) | 16 | C5 verify + meituan | `/check/prepare` / `/checkmeituan/*` |
| `/commissionConfig` | 2 | C4 scheme | `detail` / `edit` |
| `/countMeal` | 14 | C2 scheme (次卡) | `add/edit/delete/getCountMealTotal/pageRecord` |
| `/coupon` | 14 | C2 scheme (优惠券) | `createProjectCoupon` / `givingCouponBatch` |
| `/customerRecord` | 3 | C3 member | `save/page/delete` |
| `/dept` | 4 | C4 org | 部门 CRUD |
| `/dyAuth*` / `/dyProduct*` / `/dyCertificate*` | 12 | C8 integration | 抖音生态对接（可缓做） |
| **`/employee`** | **21** | **C4 staff** | **`add/edit/detail/page/loginMobileStore/loginMobileIsExist/settleSalary/editEmployeeLoginPwd`** |
| `/employeeFingerprint` | 2 | C4 attendance | 考勤指纹（salon-os 可能用 WebAuthn 替代） |
| `/employeeLevel` | 3 | C4 level | 员工等级 |
| `/employeeServe` | 2 | C4 service | 员工服务项目 |
| **`/export`** | **25** | **C5 reports** | **`memberExport/consumeBillExport/rechargeBillExport/...` ← 爬虫 bootstrap 最优路径** |
| `/extend*` | 10 | C10 custom-field | 扩展字段 |
| `/fingerprint` | 1 | C3 member | 会员指纹识别 |
| `/gift` | 6 | C2 scheme (礼品) | CRUD + `getNormalList` |
| `/industry` | 1 | C10 meta | 行业选择 |
| `/infoLabel` | 2 | C3 member | 批量打标 |
| `/integralConfig` | 2 | C2 scheme (积分) | detail/edit |
| `/inventory` | 9 | C6 inventory | `allot/inbound/outbound/query/stocktaking` |
| `/label` | 7 | C2/C3 label | 标签 CRUD |
| `/spendcategory` | 1 | C6 category | 支出类别 |
| **`/store`** | 13 | **C10 settings** | **`getMyStoreList/getChainStoreInfo/registerStore/update/createPerson`** |
| `/supplier` | 6 | C6 inventory | 供应商 |
| `/systemConfig` / `/tenantSystemConfig` | 3 | C10 settings | 系统配置 |
| `/theme` | 1 | C10 | 主题 |
| `/turnoverConfig` | 4 | C5 reports | 营收配置 |
| `/unit` | 5 | C6 inventory | 单位 |
| `/venueManage/*` | 16 | C7 appointment | 场地/房间管理（可缓做） |
| `/wechat/third/*` | 3 | C8 integration | 微信开放平台 |
| `/whitelist/oem/*` | 2 | C10 misc | 分销白名单 |

### 关键 endpoint 速查

**登录**：
- `POST /storeApp/employee/loginMobileIsExist` — 校验手机号存在
- `POST /storeApp/employee/loginMobileStore` — 登录换 token
- `GET /storeApp/employee/getDetailByToken` — token 验证 + 取员工信息
- `POST /storeApp/employee/editEmployeeLoginPwd` — 改密码

**爬虫 bootstrap 最优（/storeApp/export/*）**：
```
memberExport             会员全量
consumeBillExport        消费单
rechargeBillExport       充值单
openBillExport           开卡单
countMealExport          次卡销售
countMealOrderStatisticsExport  次卡核销明细
countMealReimburseBillExport    次卡冲销
moneyMealExport          卡金变动
moneyMealDocExportNew    卡金单据
saleBillExport           销售单
salesReturnBillExport    销售退单
repaymentBillExport      还款单
withdrawalBillExport     取款单
cancellationBillExport   作废单
giftExchangeBillExport   礼品兑换
couponBillExport         优惠券
delayBillExport          延期单
integralChangeRecordExport  积分流水
employeeExport           员工
productExport            产品
serveExport              服务项目
projectAnalyseExport     项目分析
projectOrderStatisticsExport  项目订单统计
chargeOrderStatisticsExport   充值订单统计
incomeExpensesExport     收支
noteRecordExport         备注记录
stocktakingDataExport    盘点数据
```

25 条 export 跑完 ≈ **覆盖 95% 的历史数据**。剩下 5% 用 /page API 补。

---

## 4. salon-os 对齐落地

### 4.1 合同编号映射
- C0 foundation monorepo ✅（已完成）
- C1 web foundation shell（Next.js + shadcn + i18n）← 当前
- **C2 方案**（卡类型 / 次卡 / 提成 / 积分 / 优惠券 / 礼品）
- **C3 会员**（档案 / 充值 / 标签 / 积分 / 指纹）
- **C4 员工**（档案 / 角色 / 打卡 / 薪资 / 提成方案 / 指纹→WebAuthn）
- **C5 单据 + 报表**（消费/充值/开卡/退款/调拨 + RFM/P&L/审计）
- **C6 库存**（产品 / 进销调盘 / 供应商 / 单位）
- **C7 预约**（顺延，茂日强 · 可缓做）
- **C8 集成**（短信 + WhatsApp + 抖音/美团 · 可缓做）
- **C9 多店共享**（跨店消费）
- **C10 设置**（店/部门/税/合规 CPF/GST/AIS/MOM）
- **POS** 提到一级菜单（茂日深藏在"单据→消费"下，salon-os 一级化）

### 4.2 前端菜单（Next.js sidebar 结构）
参照 `contracts/C1-foundation.md` 的 `(web)/` 路由组：

```
/zh-CN or /en
├── dashboard      (首页)
├── cashier        (POS 收银 · 提到一级 ⭐)
├── reports        (报表)
├── members        (会员)
├── staff          (员工)
├── inventory      (库存)
├── bills          (单据)
├── schemes        (方案)
├── notify         (短信/WhatsApp)
├── share          (共享)
└── settings       (设置)
```

### 4.3 i18n
- **zh-CN (简体中文)** · 主要员工用
- **en (English)** · 英文员工 + 合规导出
- 两个 locale，文件 `messages/{zh-CN,en}.json`
- 撇掉原 MASTER-PLAN 里的 ms / ta（员工池实际不需要）

### 4.4 Schema 复用
mrrj-migration 已经在 D1 `salon` 建好：`stores / employees / members / orders / attendance / scrape_log / audit_findings`。salon-os backend 的 C5 直接 `SELECT FROM`，不建新表；随业务演进再补充 `cards / card_transactions / commissions / payroll / gst_returns`。

---

*Last updated: 2026-04-22*
*Source: mrrjvip SPA bundle `umi.e603ffa8.js` (231 KB) · dashboard HTML `pages-dashboard/index.html` (213 KB)*
