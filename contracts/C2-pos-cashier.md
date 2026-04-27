# C2 · POS 收银(Cashier)

> **谁做**:Sonnet Agent A · 3-5h
> **依赖**:C9 web deploy 完成 · **S1 schema v1.2**(sys_settings + txn_discount_approvals)
> **范围**:15 页 + 折扣审批流 + 优惠券/礼品兑换

## 背景

- 参考 mrrj menu:`docs/MENU-PLAN.md` cashier 分类保留清单
- 布局:左侧菜单 cashier 在顶部一级入口(C1 已做)
- 设计系统:`docs/DESIGN-SYSTEM.md` + shadcn/ui primitives(已在 web/)

## 要交付 15 页(建议路径 `web/src/app/cashier/`)

1. `/cashier` index — 今日概览 + 快速开单
2. `/cashier/new` 开单(选客户 / 选服务 / 选员工 / 选支付)
3. `/cashier/new/service` 服务选择(按分类)
4. `/cashier/new/retail` 零售选择
5. `/cashier/new/package` 卖套餐
6. `/cashier/new/topup` 储值卡充值
7. `/cashier/new/open-card` 办新卡
8. `/cashier/new/pay` 支付界面(cash / PayNow / NETS / balance)
9. `/cashier/new/sign` 客户签名(≥ $500 卖卡触发)
10. `/cashier/new/manager-sign` 店长双签(≥ $1000 触发)
11. `/cashier/new/slip` 银行小票拍照上传(≥ $1000 触发)
12. `/cashier/orders` 今日订单列表
13. `/cashier/orders/[id]` 订单详情
14. `/cashier/refund` 退单
15. `/cashier/daily-close` 日终对账 + 日结 manager+finance 双签

## 技术约束

- 使用 fixture 数据(`web/src/lib/fixtures/`)· 不直连 API
- 所有金额 BIGINT cents 显示 SGD(div 100)
- 所有交互可点击(占位用 toast / console.log)
- Mobile-first(iPhone SE 375×667 优先)
- 对齐 mrrj 按钮位置(Joe 熟悉)

## 验收

1. ✅ 15 页全部可达 + 导航返回不崩
2. ✅ fixture 数据打了 5 个真实客户 + 5 个真实员工名字(用 docs/ENTITIES-STORES.md 对照)
3. ✅ 金额显示分加 `$` 符号,2 位小数
4. ✅ 大单 $1000 阈值触发双签 + slip 上传步骤(界面显示,不真发 API)
5. ✅ 卖卡 $500 触发客户签名步骤
6. ✅ Playwright E2E 每页 200 + 5 个关键路径 happy path 过
7. ✅ iPhone SE 响应式(无横向滚 · 按钮 44px 最低触达)
8. ✅ commit 一个 PR:`feat(cashier): C2 · 15 pages + fixture + E2E`

## 非目标

- 不接后端 API(Phase 3 再接)
- 不做 WebAuthn 签名真调(C8 接后做)
- 不处理 i18n(C7 单独做 · 本合同用 zh-CN 硬字符)

## 2026-04-24 Scope 扩展(Joe 拍板)

### 新增 3 个交互/页面
16. `/cashier/new/apply-discount` 折扣申请(选类型 pct/cents + 金额 + 原因) → 调 `POST /api/discounts/request` → 显示 pending 状态,等审批人点/扫二维码批,前端轮询
17. `/cashier/new/coupon-redeem` 优惠码输入(8 位 code · 校验 + 应用)
18. `/cashier/new/gift-redeem` 礼品兑换码输入(同上)

### 阈值全走 settings 不硬编码

页面 9/10/11 的 `$500 / $1000 / $50` 全部 **从 `sys_settings` 读**(key: `pos.card_signature_threshold_cents` / `pos.bank_slip_threshold_cents` / `pos.auto_sign_threshold_cents`)。fixture 里挂一份 mock settings。

### 折扣审批按 settings.discount.approval_tiers 路由

小折扣店长批 · 中折扣财务批 · 大折扣老板批。阈值表从 `sys_settings` key = `discount.approval_tiers` 读(JSON 数组)。

### 兑换码权限

**所有收银员都能输入优惠码/兑换码使用**(消费侧)。但**创建/作废/批量发放**归 finance 权限,不在本合同 — 在 C13。

### 验收补充

- ✅ 页 9/10/11 阈值读取 `sys_settings` fixture · 改 fixture 数字页面跟着变
- ✅ 页 16 折扣申请按百分比自动路由到 manager / finance / boss(fixture 显示对应头像 + 姓名)
- ✅ 页 17/18 输入错误 code 显示红字提示 · 正确 code 显示减免金额 + 应用

## 提示词 for Sonnet agent

读:
- `/mnt/d/claude-code-cli/wsl/projects/salon-os/CLAUDE.md`
- `/mnt/d/claude-code-cli/wsl/projects/salon-os/docs/MASTER-PLAN.md` §2 + §5
- `/mnt/d/claude-code-cli/wsl/projects/salon-os/docs/MENU-PLAN.md`(若有)
- `/mnt/d/claude-code-cli/wsl/projects/salon-os/docs/DESIGN-SYSTEM.md`
- `/mnt/c/Users/LEONARD/Desktop/salon-os/contracts/C2-pos-cashier.md`(本文件)

目标:交付上面列的 15 页 · 用 fixture · 每页都能点 · 小票界面符合 SG 习惯(GST 行可选显示)。
