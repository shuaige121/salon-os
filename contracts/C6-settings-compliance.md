# C6 · Settings + Compliance

> **谁做**:Sonnet Agent E · 3-5h · 20 + 6 页 = 26 页
> **依赖**:C9 · **S1 schema v1.2** · C8 (`permissions.ts`)

## 范围

### 系统设置(6 页)
1. `/settings` 总览
2. `/settings/entities` 法人管理(10 个 Pte Ltd)
3. `/settings/stores` 门店管理(11 + 5 closed)
4. `/settings/payment-methods` 支付方式字典(29 种)
5. `/settings/service-catalog` 服务目录
6. `/settings/price-rules` 多店不同价

### 权限 RBAC(4 页)
7. `/settings/users` 账号列表
8. `/settings/users/new` 新建账号(boss only)
9. `/settings/roles` 角色权限矩阵(5 role × N permission) · 权限字典 source of truth 在 `api/src/auth/permissions.ts` · C8 必须先建,C6 读取渲染
10. `/settings/audit` 审计日志(与 C5 共用)

### 合规 SG(5 页)
11. `/settings/gst` 各 entity GST 注册状态
12. `/settings/cpf` CPF 费率(当年)
13. `/settings/fwl` FWL lookup table(WP $450 / SP $650 / EP $0 · 来自 BUSINESS-RULES.md)
14. `/settings/sdl` SDL 0.25% 配置
15. `/settings/gst-number` 各 entity GST 号输入(M90xxxxxxxN)

### 数据管理(5 页)
16. `/settings/backups` R2 备份状态
17. `/settings/exports` 导出记录(GST F5 / IR8A / Excel)
18. `/settings/imports` 导入记录(R2 pending/processed/failed)
19. `/settings/integrations` 第三方(WhatsApp / Meta / Payoneer)
20. `/settings/danger-zone` 危险操作(重算 · 重新同步 · 只 boss)

## 技术约束

- RBAC 控制死板 · 每页头部 guard 失败 → 403 friendly 页
- Audit log 看得到自己的操作(staff)· boss 看全部
- 所有 FWL / CPF 数字必须与 `docs/BUSINESS-RULES.md` 一致 · 改了要更新同步

## 验收

1. ✅ 20 页 + 层级菜单
2. ✅ 5 role 视角切换 · 敏感页 staff 访问 403
3. ✅ FWL lookup table 硬匹配 BUSINESS-RULES.md 数据
4. ✅ `/settings/audit` 可 filter + export CSV(占位)
5. ✅ commit:`feat(settings+compliance): C6 · 20 pages + RBAC guards`

## 2026-04-24 Scope 扩展(Joe 拍板)

### 新增 6 页(总 26 页)

#### 业务规则(3 页)
21. `/settings/thresholds` POS 阈值 UI(bank_slip / auto_sign / card_signature · 改 sys_settings · finance+)
22. `/settings/discount-tiers` 折扣审批阶梯 UI(JSON 编辑器或分层表单 · sys_settings key `discount.approval_tiers` · boss only)
23. `/settings/price-strategy` 价格策略(按 entity/store 的定价倍率 · 会员日 · 折扣期)

#### 组织(1 页)
24. `/settings/departments` 部门 + 职位设置(`emp_departments` + `emp_positions` · 影响 C4)

#### GST 时序维护(1 页,替换原 11 #gst)
11-v2. `/settings/gst` 改为**每 entity 的 GST 历史维护**:展示 `org_entity_gst_history` 时间线 · 新增/编辑一行(effective_from · effective_to · is_registered · gst_rate · treatment)· finance+ 权限

#### 品牌/社媒(1 页)
25. `/settings/brands` entity 的 brand_name + fb_page_id + fb_page_name + wa_business_account_id + wa_phone_number_id(就在 `org_entities` 字段上 · boss only · 影响 C3 WhatsApp 接入)

### 新增 1 页(成本护栏显示)
26. `/settings/cost-guard` 只读展示:当前 CF Budget Alert 阈值($20) · 本月已用账单(人工填) · 禁用付费功能清单 · 红线文案

### 验收补充

- ✅ 页 21/22 保存后 `sys_settings` UPDATE · 回显即改
- ✅ 页 11-v2 增加/编辑 GST history 行保存到 `org_entity_gst_history`
- ✅ 页 25 改 fb_page_id 后 C3 WhatsApp fixture 能读到新值
- ✅ 页 24 seed 默认部门(美容/美发/前台/财务/保洁)和职位(店长/美容师/收银/学徒等)
