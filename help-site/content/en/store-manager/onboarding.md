---
title: Day 1 Onboarding
description: Store Manager account setup and permissions
---

# Store Manager · Day 1 Onboarding

## 1. Account Setup

Account created by HQ Admin, role: `Store Manager`, bound to your store.

| Field | Details |
|-------|---------|
| Login | Mobile + password + WebAuthn (recommended) |
| Primary access | Desktop browser (main) + mobile PWA (approvals) |
| Store scope | Single store (cross-store requires HQ Admin) |

## 2. Device Setup

### Desktop login

Browser → `salon-os.leonardchow.work/login`

### Mobile PWA

`salon-os.leonardchow.work/m` → Add to Home Screen — for daily close approvals and refund push notifications

### Enable WebAuthn

Settings → Security → Biometric Login. Recommended for Store Manager accounts.

### Confirm POS clock-in QR is working

POS screen should display a rotating QR code (refreshes every 10 seconds automatically).

## 3. Permissions

| Permission | Description |
|------------|-------------|
| ✅ All store transactions | View, print, export |
| ✅ Full member profiles | Including mobile number |
| ✅ Staff records (store) | Salary and commission visible |
| ✅ Daily close signing | Initiate and approve settlement |
| ✅ Refund authorisation | Up to $200 per transaction without escalation |
| ✅ Attendance management | Manual clock corrections |
| ✅ Roster / scheduling | Staff shift management |
| ✅ Device management | Bind / unbind staff devices |
| ✅ Complaint handling | Receive and resolve store complaints |
| ✅ WhatsApp (all store customers) | Can view full customer mobile numbers |
| ❌ Cross-store data | HQ Admin access required |
| ❌ Payroll release | HQ Admin / Finance only |
| ❌ GST / CPF submission | HQ Admin only |

## 4. Day 1 Checklist

- [ ] Desktop + mobile PWA login successful
- [ ] WebAuthn enabled
- [ ] POS clock-in QR confirmed working
- [ ] Reviewed staff list and permissions
- [ ] Understands daily close signing flow
- [ ] Understands refund authorisation process
- [ ] Knows the complaint management entry point

::: warning
Store Manager accounts have elevated permissions. Never share your account. Suspicious logins must be reported to HQ Admin immediately.
:::
