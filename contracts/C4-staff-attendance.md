# C4 · Staff + Attendance + HR

> **谁做**:Sonnet Agent C · 2-4h · 18 页
> **依赖**:C9
> **Depends on**:E1

## 范围

### 员工 8 页
1. `/staff` 列表(按店过滤 · active/resigned · post 分组)
2. `/staff/new` 新建(boss / HR 限)
3. `/staff/[id]` 档案(个人 + 合同 + 存证)
4. `/staff/[id]/pay` 薪酬结构(底薪 + 佣金率 + FWL)
5. `/staff/[id]/history` 调店历史(`emp_store_assignments`)
6. `/staff/[id]/commissions` 本月佣金明细
7. `/staff/[id]/attendance` 本月打卡
8. `/staff/card` 员工可视化卡片(Joe 要的重点 · 收入线 vs 支出线 color-banded)

### 打卡 4 页(Staff PWA `/m/clock`)
9. `/m/clock` 打卡主页(上下班 big button + GPS + WiFi 提示)
10. `/m/clock/history` 本月打卡 + 迟到统计
11. `/m/clock/miss` 补卡申请(需店长审批)
12. `/m/payslip` 我的工资单(本月)

### HR 6 页
13. `/hr/dashboard` HR 总览(在职 / 离职 / 入职中)
14. `/hr/onboarding` 入职流程(合同生成 · NRIC hash · WP/SP/EP · 体检)
15. `/hr/offboarding` 离职流程(结算 · 设备回收 · NDA)
16. `/hr/leave` 请假审批
17. `/hr/training` 培训记录
18. `/hr/ir8a` IR8A 导出(Phase 3 接后端)

## 技术约束

- `/m/*` 路径 = Staff 手机 PWA 专属 · mobile-first · 只能 staff 自己看
- 员工可视化卡(`/staff/card`)按 Joe 2026-04-21 原话:"两条线 · 收入线 · 支出线 · CPF/底薪/佣金/花红分色段"
- Attendance confidence score(`emp_attendance.confidence`)0-100 显示为进度条
- 底薪 / 佣金 BIGINT cents 显示 SGD

## 验收

1. ✅ 18 页 · 3 种视角(boss 全看 · manager 本店 · staff 自己)
2. ✅ 员工卡片色彩分段清晰(收入绿 · 支出灰/红 · 净利 粗体)
3. ✅ `/m/*` 在 iPhone SE 全屏友好
4. ✅ 打卡按钮物理友好(min 88px · 单手操作)
5. ✅ Fixture 用 E1 合同产出的 `docs/EMPLOYEES-ROSTER.md`(每店至少 3 confirmed 发型师)· 未 reconcile 前 C4 不 fire
6. ✅ Playwright:登录 staff → /m/clock → 打卡 → 看到记录
7. ✅ commit:`feat(staff+hr): C4 · 18 pages + PWA clock + fixture`
