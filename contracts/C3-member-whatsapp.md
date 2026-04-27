# C3 · Member + WhatsApp + Complaint

> **谁做**:Sonnet Agent B · 2-4h · 12 页
> **依赖**:C9

## 范围

### 会员 6 页
1. `/members` 列表(搜索手机 / 名字 · 活跃度过滤 · RFM 标签)
2. `/members/new` 新增(仅 Joe / 店长 · Staff 只能 view)
3. `/members/[id]` 详情(基本信息 · 卡余额 · 消费历史 · 偏好)
4. `/members/[id]/cards` 该客户所有卡 + 流水
5. `/members/[id]/visits` 消费历史(按时间线)
6. `/members/[id]/edit` 编辑(有权限梯度 · 按 RBAC)

### WhatsApp 4 页
7. `/whatsapp` 会话列表(只有店长以上)
8. `/whatsapp/[customerId]` 单客户会话窗口(客户号代理 · 员工看不到真号)
9. `/whatsapp/templates` 审批过的模板消息
10. `/whatsapp/campaigns` 群发历史

### 投诉 2 页
11. `/complaints` 待处理投诉列表(open · in_progress · SLA 剩余时间)
12. `/complaints/[id]` 投诉详情 + 回复 + 分派

## 技术约束(跟 C2 一致)

- Fixture 驱动 · 不接 API
- RBAC 按 CLAUDE.md 的 5 级(boss / finance / manager / staff / customer)
- WhatsApp 模板用真实文案(zh-CN + en placeholder)
- 投诉 SLA 从 settings 读(`/settings/complaints/sla-hours`, 默认 24h 占位) · Joe 拍值改配置,不改代码 · 过期红色警告
- **Staff 看不到客户手机号真数**(显示 `9*** *349` 脱敏 · 只有 store manager 以上看完整)

## 验收

1. ✅ 12 页 + 导航
2. ✅ 3 种 fixture role 切换(boss/manager/staff)可见性正确差异
3. ✅ 手机号脱敏在 staff 视角生效
4. ✅ WhatsApp 会话显示"代理号 +65 XXX"而非客户真号
5. ✅ 投诉 SLA 倒计时 + 超时红色
6. ✅ Playwright 关键路径 E2E(new member → view → complain → resolve)
7. ✅ commit:`feat(member+wa+complaint): C3 · 12 pages + fixture`

## 非目标

- 不真连 WhatsApp Cloud API(Phase 3 B4)
- 不做投诉 auto-routing(Phase 3 B5)
