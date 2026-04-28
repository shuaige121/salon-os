# Attendance Design · 打卡流程详细设计

> 取代企业微信 / 茂日 `/storeApp/employeeFingerprint/*`。Soft enforcement：员工体验丝滑，真假由后台 confidence 打分 + 店长人审。

## 0. 2026-04-28 产品决策

默认方案：

- **身份底座**：Salon OS 员工账号 + Salon OS session。
- **设备校验**：员工账号绑定常用手机设备；换机走店长/管理员确认。
- **现场证明**：POS 端生成短效 QR ticket；员工手机扫码后提交 GPS、出口 IP、设备指纹、浏览器信息等信号。
- **风险判断**：后台按 GPS/IP/设备/QR/排班上下文计算 confidence 和 flag reasons。
- **员工体验**：除 ticket 伪造、重放、过期等明显异常外，员工端默认显示打卡成功，不把风控细节暴露给员工。
- **管理员重点**：管理员端必须能看到每次打卡的证据链；任何“跟往常不一样”的信号要高亮，方便查 CCTV、现场人员、排班记录。

威胁模型：

- 主要风险不是员工破解系统，而是员工把账号给别人、让别人代打卡。
- 所以系统目标不是制造复杂反作弊障碍，而是让代打卡留下可核查痕迹：新设备、IP/GPS 异常、扫码 POS 不一致、排班外、历史模式突变。
- 企业微信 / WeCom 可以以后作为 SSO 外壳，但必须落回 Salon OS 自己的员工账号、session、设备绑定和打卡校验。
- WhatsApp / Facebook / 微信普通扫码更适合做通知或打开链接，不适合作为主要考勤身份源；它们不能替代 Salon OS 的工资、排班、审计闭环。

终局闭环：

```text
排班 staff_shifts
  -> 原始打卡 attendance_logs
  -> 日考勤 attendance_days
  -> 异常看板 / 管理员复核
  -> 工资 payroll_runs / payroll_items
  -> 迟到、旷工、早退、未打卡、OT、请假自动计算
  -> 工资锁定后只允许后续 adjustment 修正
```

POS 原生外壳定位：

- Windows POS 保持“原生壳 + 内部 Web UI”：用于开机自启、注册 POS terminal、保存 terminal secret、读取本机网络/蓝牙/WiFi 等更强权限。
- Web UI 仍负责美观和跨平台业务界面；原生壳只提供权限和设备桥接。
- 手机员工端优先按 PWA/Web 做：可以拿到 session、设备指纹、浏览器信息、GPS、相机扫码权限；手机号、真实 WiFi SSID/BSSID、相机硬件型号通常不能在普通浏览器里可靠直接读取，不能作为硬依赖。

## 1. 场景总览

```
┌──────────────────┐                        ┌──────────────────┐
│  POS (cashier)   │  ①点"产生打卡 QR"       │  员工手机 (PWA)  │
│  desktop browser │  每 10s rotate         │  /m/clock 页     │
│  显示 QR 码       │  ─────扫──────────>    │  扫后 submit     │
└────────┬─────────┘                        └─────────┬────────┘
         │ ② report POS fingerprint                     │ ③ submit with
         │    + public IP                               │    QR payload
         │    每 10s                                    │    + device FP
         │                                              │    + GPS
         ▼                                              ▼
                ┌────────────────────────────────┐
                │  Worker /attendance/clock-in   │
                │  ① 校验 QR 签名 + 未过期         │
                │  ② POS 的公网 IP == 手机公网 IP │◀── 核心：同 NAT → 同 WiFi
                │  ③ GPS 在店地址 100m 围栏       │
                │  ④ device FP 已绑 / cookie 在   │
                │  ⑤ 综合 confidence 0-100       │
                │  ⑥ 永远返回 "打卡成功"(soft)    │
                │  ⑦ 写 D1 attendance row        │
                │  ⑧ set cookie if new device    │
                └────────────────────────────────┘
```

## 2. QR payload 结构（cashier 产生）

每 10 秒 rotate（防拍照传播 + 离线扫码）：

```ts
// 客户端（cashier）从 server 每 10s 取一次
GET /attendance/qr-token?storeId=<>&posId=<>
→ {
  qr:  <string>,        // 内容给 QR lib 编码
  exp: 1745308800,      // epoch s, TTL 10s + 5s tolerance = 15s
}

// qr 的实际 payload（server 签名后的 JWT, HS256）
{
  iss: "salon-os",
  typ: "attendance-qr",
  sid: "store_xxx",
  pid: "pos_yyy",
  iat: <unix>,
  exp: <unix + 10>,
  nonce: <8 字节 base64>,  // 防重放
  pos_fp: <POS device hash>  // 绑定这个 POS，QR 换台设备就无效
}
```

POS 页面每 10s 调 API 取新 QR → 刷显示。`exp` 过期那刻 QR 直接灰掉 / 换图。

## 3. 同 WiFi 判断（核心信号）

**浏览器限制**：
- 浏览器 **读不到 WiFi SSID / BSSID**（隐私）
- 浏览器 **读不到本地 IP**（除 WebRTC leak，已被大多数新版 Chrome/Safari 屏蔽）

**可用信号**（按强度排序）：

### 3.1 ⭐ 公网出口 IP 匹配（最强）

- POS 浏览器访问 `/attendance/pos-heartbeat` → Worker 记录 `cf-connecting-ip`
- 手机扫码提交时 `/attendance/clock-in` → Worker 读 `cf-connecting-ip`
- **相同** → 极大概率同一路由器 NAT → 同一 WiFi
- 小店、共享办公、shopping mall 的情况：
  - 单店独占 WiFi → IP 一致 · OK
  - 商场共享 WiFi → 多店共享 IP · 假阳性（员工 A 扫 B 店的 QR 可能过 IP 匹配）→ 需要 GPS 兜底

### 3.2 WebRTC 本地 IP（部分浏览器可用）

- `new RTCPeerConnection({iceServers:[]})` 在 Chrome 老版本能 leak local IP（192.168.x.y）
- iOS Safari 全屏蔽；Chrome 新版屏蔽非 loopback 候选
- **不依赖**，作辅助信号（有则加分，没有不减分）

### 3.3 mDNS 本地发现（实验）

- POS 在本 WiFi 广播 `pos-<id>.local`
- 手机 PWA 尝试 `fetch https://pos-<id>.local:8443/ping`
- Safari 不支持 `.local` resolve；Chrome 需要用户权限弹窗
- **不做**（太麻烦、覆盖不全）

### 3.4 BSSID (SSID 哈希) via Native bridge

- 真要拿 BSSID：得做 Capacitor / Cordova plugin → 用户装 app
- salon-os 是 PWA 路线，**不做 native**
- 如果未来 native → 可实现

**结论**：以公网 IP 匹配为主信号，GPS + device FP 兜底。

## 4. Device Fingerprint

```ts
// web/src/lib/attendance/device-fp.ts
async function fingerprint(): Promise<string> {
  const fp = {
    ua:       navigator.userAgent,
    platform: navigator.platform,
    lang:     navigator.language,
    tz:       Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen:   `${screen.width}x${screen.height}@${devicePixelRatio}`,
    colors:   screen.colorDepth,
    cpus:     navigator.hardwareConcurrency,
    memory:   (navigator as any).deviceMemory ?? 0,
    webgl:    getWebGLRenderer(),  // "Apple GPU" / "Mali-G78" etc
    audio:    getAudioContextFingerprint(),
  };
  const json = JSON.stringify(fp, Object.keys(fp).sort());
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
  return bufToHex(hash).slice(0, 32);
}
```

- 首次打卡 → 员工 app 弹"此设备需要店长绑定"—— 店长扫员工手机上的绑定 QR 或输入店长密码
- 后续扫码 → fingerprint 匹配 `attendance_device_binding` 表 → 自动通过
- 换机 → 店长面板手动 revoke 旧 + 绑新（5 分钟冷却，防刷绑）

## 5. GPS 围栏 · 机器记忆策略（2026-04-22 更新）

- 每个店在 `stores.latitude / longitude` 记录店址
- 距离 < 100m → 通过；>100m → flagged 但仍 silent pass
- GPS 失败（拒权限 / 室内）→ flagged 但不拒绝

### 5.1 GPS 缓存（关键 · 员工体验）

**不要每次扫码都重新定位** · 机器记忆 3 层：

```ts
// web/src/lib/attendance/geo.ts
async function getPositionSmart(): Promise<GeolocationPosition | null> {
  // 1) 最先尝试 maximumAge=5min 的 cached fix（浏览器内置缓存）
  try {
    return await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,       // 先要快的
        maximumAge: 5 * 60 * 1000,       // 5 分钟内的 cache 直接用
        timeout: 2000,                   // 2s 不出就 fallback
      });
    });
  } catch {}

  // 2) IndexedDB 里的上次成功定位（跨会话持久 · 我们自己存）
  const stored = await idb.get('last-known-position');
  if (stored && Date.now() - stored.ts < 30 * 60 * 1000) {
    // 30 分钟内的 stored fix 仍可用 (flagged=false if distance OK)
    // 后台同步发起高精度请求更新缓存, 不阻塞 UI
    kickBackgroundRefresh();
    return stored.position;
  }

  // 3) 真要重新定位 (首次 / 超 30min / cache miss)
  return await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 8000,
    });
  });
}

// 后台静默刷新 cache
function kickBackgroundRefresh() {
  navigator.geolocation.getCurrentPosition(
    (pos) => idb.set('last-known-position', { position: pos, ts: Date.now() }),
    () => {},
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
  );
}
```

### 5.2 权限状态机器记忆

用 `Permissions API` 查权限是否 `granted`，granted 过一次后默认放行不再弹：

```ts
const perm = await navigator.permissions.query({ name: 'geolocation' });
if (perm.state === 'prompt') {
  // 首次进 /m/clock 预先 prompt 一次 (不是扫码后才问)
  // UI: 引导页 "Salon OS 需要定位来确认您在店内" + "允许" 按钮
}
// state === 'granted' → 静默用 cache
// state === 'denied' → 提示员工去设置开启 (flagged but silent pass)
```

### 5.3 watchPosition · 扫码前已就绪

进入 `/m/clock` 页面时立刻 `navigator.geolocation.watchPosition(cb)`，持续更新 cache。员工扫码那一刻，GPS 已在手，无需等待。页面卸载 / 10 分钟无活动 → `clearWatch` 省电。

### 5.4 Store location 也本地 cache

`stores.latitude/longitude` 从 API 拉回后存 IndexedDB。离线时也能算距离。每 24h refresh。

## 6. 通过规则（评分优先 · 管理员可见）

**低风险 = IP 匹配 AND GPS 近 AND QR 有效 AND 设备正常**，这些同时满足 → 静默通过（员工 / 店长 / 老板都看不到任何异常）。

任一关键条件不满足 → 打卡仍尽量记录为成功，但后台标记 `flagged`，进入管理员异常看板。只有 QR 签名伪造、ticket 重放、ticket 过期太久、账号 session 无效这类无法建立证据链的场景，才拒绝或要求重新扫码。

```python
if qr.invalid_signature or qr.replay_detected:
    # 不能建立可信证据链：拒绝或要求重扫，同时写 security log
    return reject_or_rescan(reason="qr_bad")

ip_match   = (pos.public_ip == employee_phone.public_ip) within 30s
gps_near   = employee_gps_distance_to_store_m < 100
device_ok  = employee_device in bound_or_recently_approved_devices

if ip_match and gps_near and device_ok:
    return silent_pass(flagged=False)   # 👌 不打扰任何人
else:
    return silent_pass(flagged=True, missing=[
        'ip' if not ip_match else None,
        'gps' if not gps_near else None,
        'device' if not device_ok else None,
    ])
```

**员工端始终看到**："打卡成功 · 早上好, {name}"（Fraunces italic），永不提示"异常 / 请复核"。

### 6.1 其他信号 → 只落库，不触发通知

这些信号**照样采集写到 `attendance.signals_json`**（审计用），但**不参与通过判定**、**不触发管理层提醒**：

- Device fingerprint（首次绑定后记录；新设备不一定拒打卡，但必须进入管理员复核）
- User-Agent / OS / browser / screen / hardwareConcurrency
- WebRTC 本地 IP（有则记，没有不减分）
- Cookie `att-bound` 在 / 不在
- 时间是否在排班内（排班外可能是临时调班，默认不主动通知，但在详情页醒目展示）
- GPS accuracy

将来店长/老板打开 flagged 记录点详情 → 能看到所有信号（审计/溯源），但**主动通知只在 `ip_match && gps_near` 失败时触发**。

## 6.5 管理层通知策略

### 6.5.1 什么时候通知

**仅当 `flagged=True` 时**，在两处给管理层提醒（员工不感知）：

1. **老板 / 店长仪表盘实时 badge**
   - sidebar 里"员工 → 打卡"项右侧红色数字角标（当日未处理 flagged 数）
   - Dashboard 首页卡片"⚠️ 今日异常打卡 X 条"（点进去到看板）

2. **PWA Push Notification**（老板手机 PWA 装好后）
   - 触发条件：flagged 单条 **且** 该员工 < 7 天内无历史 flagged（避免重复打扰）
   - 消息: `{员工名}在{店名}打卡 · {missing 原因简述}` · 点进 deep-link 到 flagged 详情页

### 6.5.2 文案

| 场景 | 管理层看到 |
|---|---|
| `missing=['ip']` | 🟡 {员工} 不在店内网打卡（GPS 在店） |
| `missing=['gps']` | 🟡 {员工} GPS 不在店附近（IP 在店） |
| `missing=['ip','gps']` | 🔴 {员工} IP + GPS 都异常 |
| `qr_bad` | 🔴 {员工} 扫了过期/伪造 QR |

### 6.5.3 什么**不**通知

- ✗ Device fingerprint 不匹配 / 新设备（不 push 打扰老板，但进入管理员待复核列表）
- ✗ Cookie 不在
- ✗ 时间异常（排班外不代表作弊，可能临时调班）
- ✗ UA / 浏览器变化

这些只在老板主动查 flagged 详情时才展开看到。

### 6.5.4 静默日志

所有打卡（含 `flagged=False`）都写 `attendance` + 完整 `signals_json`，保留 2 年（MOM 合规）。老板随时能回溯，但 **不主动推**。

## 7. Cookie 策略

- name: `att-bound`
- 属性: `HttpOnly; Secure; SameSite=Strict; Path=/m; Max-Age=7776000` (90d)
- 内容: `<employeeId>.<deviceFpShort>.<signedHash>` — 服务端 HS256 签名
- 首次绑定后 set
- 每次打卡 server 校验签名 + 对比 fingerprint → 匹配则免弹窗
- 设备 fingerprint 变化（换 UA / 换屏） → cookie 失效，要求重新绑定
- 90 天到期后 → 要求重新绑定（防止老 cookie 被导出盗用）

## 8. D1 Schema（给 `salon` DB）

历史 MRRJ 迁移曾计划补 `attendance_device_binding` 和 `attendance_qr_session`。当前 Salon OS lean schema 已有 `staff_shifts`、`attendance_logs`、`attendance_days`、`payroll_runs`、`payroll_items`、`payroll_adjustments`，下一步应在当前 lean schema 上演进，不再新增旧 `attendance` 表路线。

当前需要补：

- `pos_terminals`
- `clock_qr_sessions`
- `staff_devices`
- `attendance_logs.qr_session_id`
- `attendance_logs.pos_terminal_id`
- `attendance_logs.device_fp_hash`
- `attendance_logs.public_ip`
- `attendance_logs.signals_json`
- `attendance_logs.confidence`
- `attendance_logs.flagged_reason`
- `attendance_days.review_status`
- `attendance_days.anomaly_severity`
- `attendance_days.reviewed_by`
- `attendance_days.reviewed_at`

旧参考结构如下，仅保留作字段意图说明：

```sql
CREATE TABLE IF NOT EXISTS attendance_device_binding (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id       TEXT NOT NULL DEFAULT 'default',
  employee_id     TEXT NOT NULL,
  device_fp       TEXT NOT NULL,       -- sha256 hex, 前 32 字符
  device_info     TEXT NOT NULL,       -- JSON: ua / platform / screen / ...
  bound_at        TEXT NOT NULL,
  bound_by        TEXT NOT NULL,       -- 店长 employee_id
  bound_at_store  TEXT NOT NULL,
  revoked_at      TEXT,
  revoked_by      TEXT,
  last_seen_at    TEXT,
  FOREIGN KEY (employee_id) REFERENCES employees(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_att_bind_active
  ON attendance_device_binding(employee_id, device_fp)
  WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_att_bind_emp ON attendance_device_binding(employee_id);

CREATE TABLE IF NOT EXISTS attendance_qr_session (
  pos_id          TEXT PRIMARY KEY,
  store_id        TEXT NOT NULL,
  last_ip         TEXT,                -- POS 最近心跳的公网 IP
  last_heartbeat  TEXT NOT NULL,       -- 每 10s 更新一次
  pos_fp          TEXT,                -- POS device fingerprint
  FOREIGN KEY (store_id) REFERENCES stores(id)
);

-- attendance 表在 0001_init.sql 里已有；这里补列：
-- confidence / signals_json / device_fp / ip / gps_lat / gps_lng / gps_accuracy
ALTER TABLE attendance ADD COLUMN confidence INTEGER;
ALTER TABLE attendance ADD COLUMN signals_json TEXT;
ALTER TABLE attendance ADD COLUMN device_fp TEXT;
ALTER TABLE attendance ADD COLUMN ip TEXT;
ALTER TABLE attendance ADD COLUMN gps_lat REAL;
ALTER TABLE attendance ADD COLUMN gps_lng REAL;
ALTER TABLE attendance ADD COLUMN gps_accuracy REAL;
```

## 9. API Endpoint（Hono Worker）

```ts
// POS (cashier) 端
GET  /attendance/qr-token?storeId=&posId=   // 每 10s 取新 QR
POST /attendance/pos-heartbeat              // 每 10s 上报 POS 心跳（记 IP）

// 员工手机 (/m/clock)
POST /attendance/clock-in                   // body: {qr, deviceFp, deviceInfo, gps, type:in|out}
                                            // 返回 {ok:true, confidence, flagged}

// 店长面板
POST /attendance/device-binding             // 批准员工绑定新设备
GET  /attendance/flagged                    // 看 confidence < 75 的打卡
POST /attendance/revoke-binding             // 换机时撤销旧
```

## 10. UI 触点

### 10.1 cashier 页（`(web)/cashier/page.tsx`）

- 右上角放一个**按钮**：`📱 员工打卡 QR`（cinnamon · rounded-xl · hover subtle shadow）
- 点击 → 打开 **Dialog**（shadcn · `rounded-xl`）
- Dialog 内容：
  - 店名 + 时钟（大号）
  - **居中 QR 码**（300×300 · 每 10s 用 CSS transition 柔和切换）
  - 下方文字 "打开 Salon OS 员工 App → 扫此码打卡"
  - 底部 "关闭"
- Dialog 展开时 **后台 interval 每 10s** 调 `/attendance/qr-token` 取新 payload + 调 `/attendance/pos-heartbeat` 保持 IP 记录

### 10.2 员工手机 (`(mobile)/m/clock/page.tsx`)

- 主按钮：**扫码打卡**（全屏 FAB · cinnamon · `rounded-full`）
- 点击 → 调用 `BarcodeDetector` API (Chrome) 或 `@zxing/library` fallback
- 扫到后自动 POST `/attendance/clock-in`
- 成功 → 大绿色 ✓ + "已打卡 · 早上好, {name}"（Fraunces italic）
- Flagged（confidence < 75）→ 员工端仍显示成功；复核状态只给管理员看

### 10.3 店长 flagged 看板（`(web)/staff/attendance/page.tsx`）

- 表格按日期倒序
- 每行高亮 confidence < 75 的
- 可以点进去看 signals_json（哪个信号扣了分）
- "手动通过" / "驳回" / "要求重打卡" 按钮
- 详情抽屉显示：排班、首末打卡、GPS 距离和精度、POS IP / 手机 IP、设备指纹、浏览器摘要、历史常用设备/IP/GPS 模式、CCTV 备注
- 红色：IP + GPS 都异常、QR 重放/伪造、缺打卡、旷工、账号身份不匹配
- 黄色：单一 IP/GPS 异常、新设备、排班外、迟到/早退、GPS 精度弱

## 11. 边界 / TODO

- **商场共享 WiFi**（员工从 A 店扫 B 店 QR）— IP 匹配会通过但 GPS 也通过（都在商场内），需要再加 **"QR 只能被绑定该 POS 所在 store 的员工扫"**（employee.home_store_id 匹配 QR.sid）。
- **VPN 员工**：员工开 VPN → 公网 IP 变 → 失败。建议店内 WiFi 用非标网段 + 员工 app 提示"请关闭 VPN"。
- **离线场景**：商场断网 5 分钟 → 完全不可能打卡。接受（正常打卡时长几秒）。
- **时间攻击**：员工本地改时钟 → QR 过期依然显示 "未过期"。服务端用 `cf-ray` 或 `Date` header，不信任客户端时钟。
- **指纹绕过**：换浏览器 → fingerprint 变 → 要求店长绑新。真想刷：员工买台新手机 + 店长被骗。代价 > 收益，可接受。

---

## 12. 合同归属

| 做啥 | 归哪个合同 |
|---|---|
| cashier 右上角 QR 按钮 + Dialog + 每 10s 取 token | **C2 cashier (A2)** |
| `/m/clock` 扫码 + device FP + GPS 采集 + submit | **C4 staff-clock (A4)** |
| QR 签名 / heartbeat / clock-in API + confidence 打分 | **C-B1 backend (Phase 3)** · 目前 A2/A4 先 mock 后端 |
| 店长 flagged 看板 | C4 extended |
| D1 schema `0002_attendance.sql` | mrrj-migration 或 salon-os 任一（schema 复用同一 salon DB） |

---

*Last updated: 2026-04-22*
