# Attendance Payroll Automation Plan

Date: 2026-04-28

Goal: make attendance, scheduling, anomaly review, payroll deductions, and payroll locking one clean Salon OS flow.

## Product Decision

Default identity is Salon OS employee account + Salon OS session + bound employee device + short-lived POS QR ticket. Enterprise WeChat / WeCom can be added later as an SSO shell, but it must still map back to Salon OS session and use the same attendance verification.

The main fraud to catch is proxy clock-in: an employee gives someone else the account and asks that person to clock in. The system should not over-focus on hard technical blocking. It should create a clear evidence chain and make abnormal clock-ins obvious to managers.

## Current Code Status

- Fixed in this pass: `POST /api/mobile/clock` now derives `staff_id` from the authenticated Salon OS session and rejects mismatched body `staff_id`.
- Fixed in this pass: active API and old RBAC middleware no longer trust public `x-user-*` headers.
- Fixed in this pass: POS QR tickets, staff device bindings, attendance signal fields, and attendance anomalies are persisted in D1.
- Fixed in this pass: manager attendance board shows open anomalies and can mark them reviewed.
- Fixed in this pass: active lean staff performance, commission, and attendance report endpoints are mounted for the web pages.
- `rebuildAttendanceDay` only calculates first clock-in, last clock-out, worked minutes, and complete/incomplete status. It does not calculate shift-based late minutes, early leave, unpaid minutes, OT, or anomaly scoring.
- `buildPayrollItems` writes `deduction_cents: 0` and `attendance_summary_json: {}`. Attendance does not affect payroll yet.
- `attendance_logs` stores QR ticket, POS ID, device/browser details, GPS accuracy, client IP, confidence, and anomaly flags, but it still needs geofence distance and shift context.
- POS QR and mobile scan are no longer mock.
- Added POS terminal registration, heartbeat, terminal secret verification, and Windows WebView2 native shell foundation.
- Added first-pass shift-based attendance calculation and payroll deductions.
- Still needs final production payroll exports, correction-after-lock UX, and native printer/cash drawer/scanner bridges.

## Data Model Work

Add or extend:

- `pos_terminals`: registered Windows POS shell devices, store binding, terminal secret version, last heartbeat, last public IP, native capability snapshot.
- `clock_qr_sessions`: short-lived QR tickets, store, POS terminal, issued/expiry time, nonce, consumed state, POS IP at issue time.
- `staff_devices`: staff ID, device fingerprint hash, device info JSON, first seen, last seen, binding status, approved by, revoked by.
- `attendance_logs`: QR session ID, POS terminal ID, device fingerprint hash, public IP, GPS accuracy, distance to store, user agent, browser/device signal JSON, confidence, flag reasons.
- `attendance_days`: review status, review severity, anomaly summary, reviewed by/at, payroll lock reference, calculation JSON.
- `payroll_items`: use existing `deduction_cents` and `attendance_summary_json`; add adjustment rows when locked payroll needs correction.

Recommended review state values:

```text
clean
needs_review
approved
rejected
corrected
locked
```

Recommended anomaly severity:

```text
none
info
amber
red
```

## API Work

POS:

- `POST /api/pos/terminals/register`
- `POST /api/pos/terminals/heartbeat`
- `POST /api/attendance/qr-sessions`

Employee mobile:

- `POST /api/mobile/clock/scan`
- derive `staff_id` only from JWT/session, never from request body;
- verify QR expiry, replay, POS terminal, store scope, and session;
- record device/GPS/IP/browser signals;
- create `attendance_logs`;
- rebuild `attendance_days`.

Manager:

- `GET /api/attendance?date=&store_id=&review_status=`
- `GET /api/attendance/anomalies`
- `POST /api/attendance/:day_id/review`
- `POST /api/attendance/:day_id/correct`
- `POST /api/attendance/recalculate`

Payroll:

- `POST /api/payroll/runs` should read approved or manager-accepted attendance days.
- payroll lock should lock related `attendance_days` and `commission_entries`.
- corrections after lock must create a later `payroll_adjustments` row.

## Admin Attendance Board

The manager page should group by date and store, with rows highlighting deviations from normal pattern.

Red:

- QR signature invalid, replay, or impossible POS/store mismatch;
- IP and GPS both abnormal;
- missing clock-in or clock-out with no manager correction;
- absent without approved leave;
- employee session and submitted identity do not match.

Amber:

- only IP abnormal or only GPS abnormal;
- new or unapproved device;
- clock-in outside normal shift window;
- late, early leave, or unusually short worked time;
- GPS accuracy too weak to trust.

Normal:

- valid QR, expected POS/store, GPS near store, IP matches POS heartbeat, known device, within normal shift window.

Detail drawer should show:

- raw clock events;
- scheduled shift;
- first/last clock time;
- GPS distance and accuracy;
- POS IP and phone public IP;
- device fingerprint and browser summary;
- previous normal device/IP/GPS pattern;
- CCTV note field;
- review actions: approve, correct time, mark absence, require explanation.

## Attendance Calculation

For each staff/date:

```text
scheduled_minutes = shift.end_at - shift.start_at - shift.break_minutes
worked_minutes = last_clock_out_at - first_clock_in_at - actual_break_minutes
late_minutes = max(0, first_clock_in_at - shift.start_at - grace_late_minutes)
early_leave_minutes = max(0, shift.end_at - last_clock_out_at - grace_early_leave_minutes)
ot_minutes = max(0, worked_minutes - scheduled_minutes - ot_grace_minutes)
unpaid_minutes = approved_unpaid_leave_minutes + confirmed_absence_or_missing_clock_minutes
```

If clock-out is missing, keep the day `incomplete` until a manager fixes or approves fallback.

## Payroll Calculation

Monthly salaried staff:

- base salary stays in `basic_pay_cents`;
- absence deduction is pro-rated from base salary;
- lateness deduction starts from `$1/min`;
- monthly lateness deduction cap is `$60`;
- early leave and unpaid leave are pro-rated after manager policy approval;
- OT only pays when approved.

Hourly staff:

- `hourly_pay_cents = worked_minutes * hourly_rate_cents / 60`;
- late/absence normally affects paid minutes rather than a separate salary deduction.

Payroll item:

```text
gross_pay_cents =
  basic_pay_cents
  + hourly_pay_cents
  + ot_pay_cents
  + commission_cents
  + allowance_cents
  + bonus_cents
  - deduction_cents
```

`attendance_summary_json` should include scheduled days, worked days, late minutes, capped late deduction, absences, early leave, unpaid leave, approved OT, incomplete days, and reviewed anomaly count.

## Test Work

Add tests for:

- spoofed mobile request cannot clock for another staff member;
- expired/replayed QR is rejected or requires rescan;
- valid QR creates attendance log and attendance day;
- new device creates an amber review record;
- IP + GPS abnormal creates red review record;
- late minutes and early leave are calculated from published shift;
- missing clock-out blocks payroll lock until manager review;
- monthly `$60` lateness deduction cap;
- locked payroll corrections go through `payroll_adjustments`.

## Implementation Order

1. Add QR/session/device/anomaly schema.
2. Done: implement POS terminal + QR ticket endpoints.
3. Done: implement mobile scan endpoint and remove mock clock route.
4. Done first pass: rebuild `attendance_days` from shifts and logs.
5. Done first pass: build manager anomaly board.
6. Done first pass: wire payroll deductions and payroll lock.
7. Done first pass: add route-contract and payroll/attendance unit tests.
8. Continue: build evidence drawer, CCTV note, correction/re-clock actions.
9. Continue: build payroll correction UX, payslip export, bank export, and statutory export gates.
