# C5 · Reports

> **谁做**:Sonnet Agent D · 3-5h · 25 页
> **依赖**:C9 · **S1 schema v1.2**(`org_entity_gst_history` 必须存在)

## 范围

核心思想:**全部报表从 `txn_orders` + 将来的 `fin_journal_postings` 算**,不另外写业务聚合 SQL。

### 收入(8 页)
1. `/reports/revenue` 总览 · 按店 / 按品牌 / 按期间
2. `/reports/revenue/daily` 日收入
3. `/reports/revenue/weekly` 周收入
4. `/reports/revenue/monthly` 月收入
5. `/reports/revenue/by-service` 按服务类型
6. `/reports/revenue/by-employee` 按员工
7. `/reports/revenue/by-payment` 按支付方式
8. `/reports/revenue/by-member-rfm` 按客户 RFM 分层

### P&L(5 页)
9. `/reports/pl` 利润表(revenue − cost)
10. `/reports/pl/cost-detail` 成本构成(基本工资 + CPF + FWL + 租 + 水电)
11. `/reports/pl/entity` 按法人(10 个 Pte Ltd)
12. `/reports/pl/store` 按店
13. `/reports/pl/comparison` 环比 / 同比

### 客户(4 页)
14. `/reports/customer/rfm` RFM 分层(Champion / Loyal / AtRisk ...)
15. `/reports/customer/cohort` 留存 cohort
16. `/reports/customer/top` TOP 100 大客户
17. `/reports/customer/dormant` 休眠客户(> 90 天未来)

### 员工(4 页)
18. `/reports/staff/performance` 员工绩效(收入 / 件数 / 新客)
19. `/reports/staff/commission` 佣金结算(月 / 季)
20. `/reports/staff/tenure` 入职时长分析
21. `/reports/staff/churn` 离职率 + 关联门店影响(Joe 提过)

### GST + 合规(4 页)
22. `/reports/gst` GST F5 预览(按 entity 9%)
23. `/reports/cpf` CPF CFF 导出(每月)
24. `/reports/ir8a` IR8A AIS 导出(每年 3/1)
25. `/reports/audit` 审计日志(sys_audit_log 搜索 + filter)

## 技术约束

- 所有金额 BIGINT cents · 显示 SGD 2 位小数
- Charts:用 `recharts` 或 `tremor`(shadcn 兼容)
- 时间粒度切换器(day / week / month)顶栏复用
- Export:所有页 → Excel 按钮(先占位 toast)
- 初期 fixture · 数据从现有 `sg` D1 的 137k 订单通过 REST API 拉(C9 deploy 后可)

## 验收

1. ✅ 25 页 · 主框架统一(时间 + 店 + 品牌过滤)
2. ✅ 至少 5 页用真 D1 数据 fetch 验证(按店收入 / 按员工 / 按支付方式)
3. ✅ RFM 分层算法在前端临时实现 · Phase 3 后端给 `/reports/customer/rfm` endpoint 后切过去
4. ✅ `/reports/audit` 可搜 actor_user / action / subject_type
5. ✅ GST/PL/revenue 按 `entity_id` 和 `store_id` 双维度都能切
6. ✅ **GST 按订单 business_date 去 `org_entity_gst_history` 时序 lookup**:给定 `(entity_id, date)` 返回当时的 `is_registered` / `gst_rate` / `treatment`。实现一个 `web/src/lib/gst.ts` helper · 若 treatment=`absorbed` 则从订单金额反算含税拆分 · 若 `add_on` 则订单金额 + GST 分开显示
7. ✅ `/reports/gst` 不再打 `provisional` banner(S1 后 GST 是时序权威值) · 但要求 Joe 在 `/settings/gst` 把 10 entity 的 GST history 补齐 · 否则报表按 seed 初始值(is_registered=0)显示 $0
6. ✅ commit:`feat(reports): C5 · 25 pages + charts + fixture/REST hybrid`

## 非目标

- 不做真正的 GST/CPF/IR8A 导出(Phase 3 B6)
- 不做 scheduled email report(未来)
- 不做跨 entity 合并报表
