# Contract CF2 · Scheduling（员工排班 + 跨店借人）

**执行方**: 后续 agent（Codex 优先 · 或 Claude subagent）
**工期**: ~3-4 h（schema + API + UI + RBAC）
**依赖**:
- A1 foundation ✅ master
- A4 staff-clock ✅ feat/a4-staff-clock（pending merge · 有 `/staff/[id]` 排班 tab placeholder）
- mrrj-salon D1 `mrrj-salon` schema（migration 0002 未来建）

---

## 1. 业务规则（Joe 2026-04-22）

1. 每个员工能**看到自己的排班**（跨多店 · 他可能轮换）
2. **店长只能排自己店的班**（不能直接指派其他店的员工）
3. **跨店借人**：店长 A 需要 B 店某员工 → 发起 `borrow_request` → B 店长收到 · 批准 / 拒绝 → 批准后该员工在那天进 A 店的 schedule（标 `is_borrowed=1`）
4. **RBAC 硬规则**（后端 middleware 强制 · 前端只隐藏 UI，不可信）：
   - **staff**: 只 `GET /my-schedule?from=&to=`
   - **manager**（单店店长）: CRUD 自己店的 schedules + CRUD 自己店的 borrow_requests · 只看自己店的员工
   - **regional_manager**（区域经理 · 2026-04-22 新增）: CRUD 自己 region 覆盖的多店排班 + 借人 · **可以看/安排 region 内所有员工** · 借人请求可自批（from_store 和 to_store 都在自己 region 内时不需跨 region 审批）
   - **boss / finance**: 全权（跨 region + 跨店读写 + 审计 · "可以所有人"）

---

## 1.5 Regional Manager 结构（新增）

`employees` 表加 2 列:
```sql
ALTER TABLE employees ADD COLUMN managed_region TEXT;
-- 区域标识 · 例 'north' / 'central' / 'jurong' · null = 非区域经理
ALTER TABLE employees ADD COLUMN managed_stores_json TEXT;
-- JSON array of store_id · 区域经理覆盖的店 · 例 '["store1","store2","store3"]'
```

`employees.role` 扩展 enum:
```
'boss' | 'finance' | 'regional_manager' | 'manager' | 'staff' | 'customer'
```

**后端权限函数**（pseudo）:
```ts
function canAccessStore(user: Employee, storeId: string): boolean {
  if (user.role === 'boss' || user.role === 'finance') return true;
  if (user.role === 'regional_manager') {
    const stores = JSON.parse(user.managed_stores_json ?? '[]') as string[];
    return stores.includes(storeId);
  }
  if (user.role === 'manager') return user.home_store_id === storeId;
  return false;  // staff / customer
}

function canAccessEmployee(user: Employee, target: Employee): boolean {
  if (user.id === target.id) return true;  // 自己
  if (user.role === 'boss' || user.role === 'finance') return true;
  if (user.role === 'regional_manager') {
    const stores = JSON.parse(user.managed_stores_json ?? '[]') as string[];
    return stores.includes(target.home_store_id ?? '');
  }
  if (user.role === 'manager') {
    return target.home_store_id === user.home_store_id;
  }
  return false;
}
```

## 2. D1 Schema（`migration 0003_scheduling.sql`）

```sql
CREATE TABLE IF NOT EXISTS schedules (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  employee_id     TEXT NOT NULL,
  store_id        TEXT NOT NULL,           -- 排班的目标店
  date            TEXT NOT NULL,           -- YYYY-MM-DD SGT
  shift_start     TEXT NOT NULL,           -- ISO datetime · UTC or +08:00
  shift_end       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'planned',
                  -- 'planned' | 'worked' | 'missed' | 'canceled' | 'absent'
  is_borrowed     INTEGER NOT NULL DEFAULT 0,  -- 0|1 · 该班次是否从别店借来
  borrow_request_id INTEGER,                   -- FK schedule_borrow_requests.id (if is_borrowed=1)
  created_by      TEXT NOT NULL,           -- 排班人 employee_id (店长)
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  notes           TEXT,
  FOREIGN KEY (employee_id) REFERENCES employees(id),
  FOREIGN KEY (store_id) REFERENCES stores(id),
  UNIQUE (tenant_id, employee_id, date, shift_start)
);
CREATE INDEX IF NOT EXISTS idx_sched_emp_date  ON schedules(employee_id, date);
CREATE INDEX IF NOT EXISTS idx_sched_store_date ON schedules(store_id, date);
CREATE INDEX IF NOT EXISTS idx_sched_status    ON schedules(status);

CREATE TABLE IF NOT EXISTS schedule_borrow_requests (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  from_store_id   TEXT NOT NULL,           -- 发起店（要人的店）
  to_store_id     TEXT NOT NULL,           -- 目标店（被借的员工所在店）
  employee_id     TEXT NOT NULL,           -- 要借的员工
  date            TEXT NOT NULL,           -- 要借的日期
  shift_start     TEXT NOT NULL,
  shift_end       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending',
                  -- 'pending' | 'approved' | 'rejected' | 'canceled' | 'expired'
  requested_by    TEXT NOT NULL,           -- 发起店长 employee_id
  responded_by    TEXT,                    -- 目标店长 employee_id
  reason          TEXT,                    -- 借人原因 / 备注
  rejection_reason TEXT,                   -- 拒绝原因（如 rejected）
  requested_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  responded_at    TEXT,
  expires_at      TEXT,                    -- 过期时间（如 date 过期自动 expired）
  FOREIGN KEY (employee_id) REFERENCES employees(id),
  FOREIGN KEY (from_store_id) REFERENCES stores(id),
  FOREIGN KEY (to_store_id) REFERENCES stores(id)
);
CREATE INDEX IF NOT EXISTS idx_brw_to_store_status ON schedule_borrow_requests(to_store_id, status);
CREATE INDEX IF NOT EXISTS idx_brw_from_store     ON schedule_borrow_requests(from_store_id);
CREATE INDEX IF NOT EXISTS idx_brw_employee_date  ON schedule_borrow_requests(employee_id, date);
```

---

## 3. API（salon-os 未来 C-B1 backend · 或先 mrrj-migration api worker 扩展）

| Path | Method | Role | Body / Query |
|---|---|---|---|
| `/schedules/my` | GET | staff+ | `?from=YYYY-MM-DD&to=YYYY-MM-DD` · 返回自己的 |
| `/schedules/store/:storeId` | GET | manager@store / boss / finance | 按店查周/月 |
| `/schedules` | POST | manager@store | body: `{employee_id, store_id, date, shift_start, shift_end, notes}` — 后端校验 `store_id == manager.home_store_id` OR employee 通过 approved borrow |
| `/schedules/:id` | PATCH / DELETE | manager@same-store | 改/删自己店的 |
| `/borrow-requests` | POST | manager@from-store | 发起借人 · body: `{to_store_id, employee_id, date, shift_start, shift_end, reason}` |
| `/borrow-requests/inbound` | GET | manager@to-store | 收到的待批准 |
| `/borrow-requests/outbound` | GET | manager@from-store | 发出的（含历史） |
| `/borrow-requests/:id/approve` | POST | manager@to-store | 批准 → 自动创建对应 schedule · `is_borrowed=1` |
| `/borrow-requests/:id/reject` | POST | manager@to-store | 拒绝 · body: `{rejection_reason}` |
| `/borrow-requests/:id/cancel` | POST | manager@from-store | 发起方撤回（仅 pending 时） |

**后端 middleware 强约束**:
- 任何 POST/PATCH/DELETE schedule → 检查 `schedule.store_id == caller.home_store_id` OR `caller.role ∈ {boss,finance}`
- POST borrow-request → 检查 `from_store_id == caller.home_store_id`
- Approve/reject borrow → 检查 `to_store_id == caller.home_store_id`

---

## 4. 前端（salon-os · 新增 3 个页面）

### 4.1 `/staff/schedule/my` · 员工自己的排班（任何 role）
- 周日历视图（周一-周日 7 列）· 每格显示当天班次（店名 + 时间段）
- 彩色区分：正常（cinnamon）/ 借调（sage green · 带 "📦 借" 小标）
- mobile: 按日 list
- 数据：`GET /schedules/my?from=<week-monday>&to=<week-sunday>`

### 4.2 `/staff/schedule/store/[storeId]` · 店长排班看板（manager+）
- 主视图：**员工 × 日期** 矩阵（row=员工 / col=日 · 一周或一月）
- 空格 click → 打开"排班 Dialog"（shadcn · rounded-xl）
  - 时间段 picker · notes · 保存
- 填格 click → 编辑 / 删除
- 右上 "📤 借人" 按钮 → "Borrow Dialog"
  - 选目标店 · 选员工（搜） · 日期 · 时间段 · 原因
  - 提交 → POST /borrow-requests → toast "已发送请求 · 等待 {to_store} 店长批准"
- URL 里 `storeId` 默认 = `manager.home_store_id` · boss 可切换 store

### 4.3 `/staff/schedule/borrow` · 借人申请中心（manager+）
- 顶 tab: **收到（Inbound）| 发出（Outbound）| 已处理**
- Inbound 列表：卡片式 · 每张显示 "来自 {from_store}" + 员工 + 日期 + 时间段 + 原因 + **批准 / 拒绝**按钮
- Outbound 列表：自己发的请求 + 状态 badge + 可取消（仅 pending）
- 拒绝时弹 input: `rejection_reason`
- 批准时：确认 dialog → 后端自动创建对应 schedule 行 `is_borrowed=1`

### 4.4 通知
- Inbound 有新 `pending` request → 店长 Dashboard 红点（`/dashboard` 上加 badge `📤 X`）
- PWA Push（Phase 2 接通 WebAuthn/Push manager 后）
- WhatsApp Cloud API 通知（可选 · C8 集成）

---

## 5. i18n keys

两个 locale（zh-CN + en）加 namespace `schedule.*` 和 `borrow.*`：

```json
"schedule": {
  "my":      "我的排班" / "My Schedule",
  "store":   "店铺排班" / "Store Schedule",
  "borrow":  "借人申请" / "Borrow Request",
  "shift":   "班次" / "Shift",
  "planned": "待上班" / "Planned",
  "worked":  "已上班" / "Worked",
  "missed":  "缺勤" / "Missed",
  "borrowed_badge": "借" / "Borrowed",
  "add_shift": "排班" / "Add Shift",
  "edit_shift": "编辑班次" / "Edit Shift",
  "delete_shift": "删除班次" / "Delete Shift"
},
"borrow": {
  "title":        "借人申请" / "Borrow Requests",
  "inbound":      "收到" / "Inbound",
  "outbound":     "发出" / "Outbound",
  "history":      "已处理" / "History",
  "approve":      "批准" / "Approve",
  "reject":       "拒绝" / "Reject",
  "cancel":       "取消" / "Cancel",
  "reason":       "原因" / "Reason",
  "rejection_reason": "拒绝原因" / "Rejection Reason",
  "from_store":   "来自" / "From Store",
  "to_store":     "借向" / "To Store",
  "pending":      "待批准" / "Pending",
  "approved":     "已批准" / "Approved",
  "rejected":     "已拒绝" / "Rejected",
  "new_request":  "发起借人" / "New Borrow Request"
}
```

---

## 6. 菜单

Sidebar "员工" 项下，增加二级菜单（或 `/staff/schedule/*` 独立子路由）：
- 员工列表 `/staff`
- 我的排班 `/staff/schedule/my`（staff+ · 入口）
- 店铺排班 `/staff/schedule/store/:id`（manager+ · 入口）
- 借人申请 `/staff/schedule/borrow`（manager+ · 有 badge 数字 = pending inbound count）
- 打卡看板 `/staff/attendance`（已有）

---

## 7. 与 attendance 的对账

当日 `attendance` 有记录 + 当日有 planned schedule → schedule.status = `worked`（cron 每日 23:00 跑）
当日 planned schedule 但无 attendance → `missed` · 店长次日看板 alert
Attendance 但无 schedule（未排班却来上班） → flagged "unplanned attendance"（给店长审）

这逻辑可在 salon-os backend 的 daily cron 实现（C-B1 范围）。

---

## 8. 验收标准

- [ ] 3 个 schedule 页面 + 1 borrow 页面都能渲染（mock data + SWR）
- [ ] 店长角色切换时 RBAC 前端隐藏 `/store/:id` 里非自己店的行（真强制在后端）
- [ ] 发借人申请 → 目标店长 `inbound` list 立刻出现（用 SWR optimistic update）
- [ ] 批准 → 对应 schedule 出现在 `/my` 页的那天 + 带 "借" 标
- [ ] Dashboard pending inbound badge 实时
- [ ] 两 locale 均 OK · iPhone SE 不出横滚
- [ ] `pnpm -F web build / typecheck` 绿
- [ ] `wrangler deploy --dry-run` 绿

## 9. 不做

- 真通知（PWA push + WhatsApp）→ Phase 2 集成
- 复杂的排班优化算法（AI 建议排班）→ Phase 3
- 员工直接拒绝被排班 → v2（先默认店长排啥员工上啥）
- 节假日 / 带薪休假规则 → 另写合同

---

## 10. 执行顺序建议

1. **先出 migration 0003_scheduling.sql**（mrrj-migration 仓 · 可能 AS3 顺手加）
2. **apply 到 `mrrj-salon` D1**
3. **salon-os 前端 3 页面 + i18n**（新建一个 subagent "AF3 · scheduling"）
4. **API endpoints** · 先在 api worker 扩展（读 only），写 endpoint 留 C-B1 backend 做鉴权 middleware

当前 4 agent 里无人做这个 · 等它们完成后，派 **AF3 · scheduling** agent 单独接这份合同。
