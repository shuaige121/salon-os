# A4 Deliverables · Staff + Clock · 2026-04-22

Execution agent: **A4** (Claude Opus 4.7 · 1M). Branch:
`feat/a4-staff-clock` (open, NOT merged to `master`). Based on A1 foundation
(`f2fe645`).

Contract inputs:
- `contracts/FOUNDATION-DELIVERABLES.md`
- `docs/DESIGN-SYSTEM.md` §3 · §6 (mobile rules)
- `docs/MRRJ-REFERENCE.md` §2.2 (employee field dictionary, profit3y formula)
- `docs/ATTENDANCE-DESIGN.md` §4 · §10.2 · §10.3 (device-fp, /m/clock,
  flagged board)
- `docs/MASTER-PLAN.md` §4 (NRIC isolation) · §5 (soft enforcement)

---

## 1. Routes shipped

| Route | Purpose | File |
|---|---|---|
| `/[locale]/staff` | Employee directory with filters | `src/app/[locale]/(web)/staff/page.tsx` |
| `/[locale]/staff/[id]` | Per-employee 5-tab detail | `src/app/[locale]/(web)/staff/[id]/page.tsx` |
| `/[locale]/staff/attendance` | Manager flagged board | `src/app/[locale]/(web)/staff/attendance/page.tsx` |
| `/[locale]/m/clock` | Employee PWA clock-in | `src/app/[locale]/(mobile)/m/clock/page.tsx` |
| `POST /api/attendance/clock-in` | Mock clock-in (returns `{ok, flagged, confidence}`) | `src/app/api/attendance/clock-in/route.ts` |

All routes render 200 under both `zh-CN` and `en` with
`Cookie: salon_os_session=1`. See §5 verification.

## 2. Components added

Under `src/components/app/staff/`:

| File | Role |
|---|---|
| `staff-list-client.tsx` | Filters + table + row actions |
| `staff-detail-tabs.tsx` | Radix Tabs wrapper switching between 5 panels |
| `salary-panel.tsx` | Base / levy / CPF / monthlyTotalCost / profit3y grid + monthly breakdown |
| `schedule-panel.tsx` | 7-day roster grid (rest-day dashed state) |
| `attendance-panel.tsx` | 30-day punch list (per employee) |
| `commission-panel.tsx` | Active scheme rates + tier ladder |
| `devices-panel.tsx` | Bound devices table + "+Bind" opens BindDeviceDialog |
| `bind-device-dialog.tsx` | 5-min rotating bind QR (deterministic checkerboard placeholder) |
| `attendance-board-client.tsx` | /staff/attendance tabs + table + signal dialog |
| `nric-field.tsx` | Client-side RBAC gate — finance sees raw NRIC; everyone else sees masked + "仅财务可见" |
| `nationality-badge.tsx` | Small pure component reused across list/detail |

Under `src/components/app/clock/`:

| File | Role |
|---|---|
| `clock-client.tsx` | Full state machine: idle → scanning → processing → success / error; Tabs for clock/history |
| `scanner.ts` | Camera + BarcodeDetector primary / `@zxing/library` fallback |

Under `src/components/ui/`:

| File | Role |
|---|---|
| `tabs.tsx` | Radix Tabs with Claude tokens (active pill = surface-elev + shadow-sm) |
| `table.tsx` | Thin composable wrappers — no DSL; respects §3 borderless / even-row surface |

Utilities:

- `src/lib/money.ts` — cents → SGD formatter (zh-SG / en-SG locales)
- `src/lib/fixtures/stores.ts` — 8 real Dan Hana-group locations with lat/lng
- `src/lib/fixtures/staff.ts` — 50-employee dataset + schedule / attendance /
  devices / commission helpers; **`profit3yCents()` uses serviceRevenue −
  estTotalCost3y (no `+ createAmount`)** per MRRJ-REFERENCE §2.2
- `src/lib/attendance/device-fp.ts` — `collectDeviceInfo()` /
  `fingerprint()` (SHA-256 hex, 32 chars) / `getGps()` (8s timeout)

## 3. i18n keys

Added under both `messages/zh-CN.json` and `messages/en.json`:

```
staff.*                   // list + detail + attendanceBoard + bindDialog
clock.*                   // tabs / cta / success / history
```

No top-level `common.*` mutation. Namespace layout documented in FOUNDATION
§3 respected.

## 4. Soft enforcement — how the flow looks

```
Employee  ─── scan QR ───► POST /api/attendance/clock-in
   ▲                                   │
   │      always "打卡成功"(green ✓)  │
   └───────────────────────────────────┘

Manager   ─── /staff/attendance ──► flagged Tab default
                                     ↓ click "详情"
                                Dialog: signals_json ✓/✗
```

Flagged punches on the employee side surface a quiet "需要店长复核" Badge
below the greeting per ATTENDANCE-DESIGN §10.2 note — intentional, never
alarming. On the manager side, flagged rows are tinted danger-ish and
surfaced first.

## 5. Verification

```bash
pnpm -F web typecheck                # clean
pnpm -F web build                    # success · 41 routes · shared JS 102 kB
pnpm -F web deploy:dry               # OpenNext bundle 6.5 MB / gzip 1.3 MB
```

Live dev smoke (`pnpm -F web dev`, with `Cookie: salon_os_session=1`):

```
/zh-CN/login                    200
/zh-CN/staff                    200  — renders "员工" + 50 rows + filters
/zh-CN/staff/emp_001            200  — renders "E001" / "工号" / "月底薪"
/zh-CN/staff/E001               200  — same (getEmployeeById accepts both)
/zh-CN/staff/attendance         200  — renders "打卡看板" + "flagged"
/zh-CN/m/clock                  200  — renders "Salon OS" + "扫码打卡" FAB
/en/staff                       200
/en/m/clock                     200
/zh-CN/demo                     200  — A1 regression OK
/zh-CN/dashboard                200  — A1 regression OK
POST /api/attendance/clock-in   200  — returns {ok, flagged, confidence, signals}
```

iPhone SE viewport (375×667) check: `/m/clock` FAB is `size-44` (176 px)
centred inside `max-w-md` (448 px) with 16 px padding on each side — fits
comfortably in the 375 px frame with room for safe-area insets. Cancel
button is `min-h-[44px] min-w-[180px]` meeting iOS HIG.

## 6. Scope checklist (vs A4 prompt)

| Scope item | Status |
|---|---|
| §1 Staff list with 5 filters + table + row actions + new-employee CTA | ✅ |
| §1 50-row fixture incl. SGP/MYS/CHN/other + hasSalary=43/50 | ✅ (fixtures/staff.ts) |
| §2 Detail left-card basic info + NRIC RBAC | ✅ |
| §2 Salary tab with monthly_total_cost per BUSINESS-RULES + profit3y (no +createAmount) | ✅ |
| §2 Schedule tab weekly | ✅ (mon..sun grid, off-day dashed) |
| §2 Attendance tab 30-day list + flagged badges | ✅ |
| §2 Commission tab current scheme | ✅ |
| §2 Devices tab + "+bind new device" | ✅ |
| §3 /staff/attendance tabs (all/flagged/today) + signals dialog + actions | ✅ |
| §4 /m/clock mobile-first FAB + BarcodeDetector + zxing fallback | ✅ |
| §4 device fingerprint + GPS + POST mock API | ✅ |
| §4 success screen + Fraunces italic greeting | ✅ |
| §4 flagged soft-indication on employee side | ✅ (small Badge only) |
| §4 history tab | ✅ |
| §5 5-minute rotating bind QR dialog | ✅ |
| i18n zh-CN + en for every new string | ✅ |
| tabular-nums on all money + time cells | ✅ |
| touch ≥ 44×44 px on mobile | ✅ (FAB 176 px, cancel h-11 = 44 px) |
| Don't touch A2-A5 namespaces / docs / api | ✅ |

## 7. Tech debt / caveats

1. **BarcodeDetector coverage**: Safari ≤ 16 ships `@zxing/library`. Newer
   iOS (17+) has native support; we auto-detect. No torch / zoom control yet
   — iPhone SE camera is adequate for the 300 px POS QR but a torch would
   help low-light salons. Tracked for Phase-3 polish.
2. **QR rendering is a deterministic checkerboard placeholder**, not a real
   QR. Reason: avoids shipping an extra dep (qrcode-generator) before we
   know the final JWT payload shape from C-B1. Swap to a signed PNG when
   `/attendance/qr-token` lands.
3. **Bind-device dialog is UI-only** — the "submit" click just closes. Real
   flow (employee scans bind-QR → submits fingerprint → manager signs) will
   come via C-B1 `/attendance/device-binding`.
4. **NRIC RBAC is client-side only** (reads role from the mock session via
   `localStorage`). Server-enforced in the real Hono middleware per
   MASTER-PLAN §4.
5. **`/m/clock` does not currently check which employee owns the session**:
   `STAFF_FIXTURES[0]` is used for greeting. Once C-B1 lands `/me`, wire it
   through; this was intentional so every unauth test account sees a live
   page instead of a loading spinner.
6. **Mock API confidence is randomised** — just enough signal for dev
   smoke. Real Hono worker computes per ATTENDANCE-DESIGN §6.
7. **No PNG QR payload verification** on the mobile side yet — we accept any
   string BarcodeDetector reads. Signature verification lands with the
   real backend.

## 8. Touched files (27)

```
.gitignore                                                        M
contracts/A4-DELIVERABLES.md                                      A
pnpm-lock.yaml                                                    M
web/messages/en.json                                              M
web/messages/zh-CN.json                                           M
web/package.json                                                  M
web/src/app/[locale]/(mobile)/m/clock/page.tsx                    M
web/src/app/[locale]/(web)/staff/[id]/page.tsx                    A
web/src/app/[locale]/(web)/staff/attendance/page.tsx              A
web/src/app/[locale]/(web)/staff/page.tsx                         M
web/src/app/api/attendance/clock-in/route.ts                      A
web/src/components/app/clock/clock-client.tsx                     A
web/src/components/app/clock/scanner.ts                           A
web/src/components/app/staff/attendance-board-client.tsx          A
web/src/components/app/staff/attendance-panel.tsx                 A
web/src/components/app/staff/bind-device-dialog.tsx               A
web/src/components/app/staff/commission-panel.tsx                 A
web/src/components/app/staff/devices-panel.tsx                    A
web/src/components/app/staff/nationality-badge.tsx                A
web/src/components/app/staff/nric-field.tsx                       A
web/src/components/app/staff/salary-panel.tsx                     A
web/src/components/app/staff/schedule-panel.tsx                   A
web/src/components/app/staff/staff-detail-tabs.tsx                A
web/src/components/app/staff/staff-list-client.tsx                A
web/src/components/ui/table.tsx                                   A
web/src/components/ui/tabs.tsx                                    A
web/src/lib/attendance/device-fp.ts                               A
web/src/lib/fixtures/staff.ts                                     A
web/src/lib/fixtures/stores.ts                                    A
web/src/lib/money.ts                                              A
```

## 9. Commit map

```
df96580 feat(web):   i18n namespaces + Tabs/Table primitives + money util
1775ce7 feat(staff): 50-employee + 8-store fixtures
1f6aae2 feat(staff): /staff directory + /staff/[id] 5-tab detail page
e6b2d15 feat(staff): /staff/attendance manager flagged board
4fc8583 feat(clock): /m/clock employee PWA + mock API
```

## 10. Handoff to A5 / C-B1

- A5 (reports) can reuse `formatCents` and `STAFF_FIXTURES` for employee P&L
  mock data.
- C-B1 backend owes us:
  - `GET /employee/page` — replaces `STAFF_FIXTURES`
  - `GET /employee/:id` — replaces `getEmployeeById`
  - `POST /attendance/clock-in` — replace `/api/attendance/clock-in`
  - `GET /attendance/flagged` — replace the flat-mapped RSC read
  - `POST /attendance/device-binding` — wire `BindDeviceDialog` submit

The fixture types are deliberately narrow mirrors of mrrj DB columns, so
drop-in replacement stays cheap.

---

*Last updated: 2026-04-22*
