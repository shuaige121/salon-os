---
title: Day 1 Onboarding
description: HQ Admin account setup and permissions
---

# HQ Admin · Day 1 Onboarding

## 1. Account Setup

Account created by Boss or existing HQ Admin. Role: `Finance` or `HQ Admin` per responsibilities.

| Field | Details |
|-------|---------|
| Scope | Full tenant · all 10 legal entities · 17 stores |
| Login | Mobile + password + WebAuthn (mandatory) |

## 2. Security Setup

### Mandatory: enable WebAuthn

First login → Settings → Security → Biometric Login. HQ Admin accounts cannot skip this step.

### Review permission scope

Confirm with Boss: Finance (payroll + reports) vs. HQ Admin (+ system config + staff management).

### Understand tenant structure

Menu → Settings → Organisation → view 10 Pte Ltd entities, 17 stores, 6 brand groups.

## 3. Permissions

| Permission | Description |
|------------|-------------|
| ✅ All tenant transactions | 17 stores, full history |
| ✅ Full member profiles | Including mobile numbers |
| ✅ Full staff records | Salary, commission, work pass type |
| ✅ NRIC / FIN | Isolated storage, 2FA required to decrypt |
| ✅ Payroll approval + signing | Company-wide payroll release |
| ✅ GST F5 drafting | Quarterly IRAS submission |
| ✅ CPF CFF | Monthly submission |
| ✅ IR8A | Annual AIS submission |
| ✅ System configuration | Tax rates, service prices |
| ✅ All staff account management | Create / lock company-wide |
| ✅ Cross-store daily close review | Final approval layer |
| ✅ Report export | P&L · commission · attendance · member |

## 4. Day 1 Checklist

- [ ] Login + WebAuthn enabled
- [ ] Understands 10-entity + 17-store org structure
- [ ] Daily close review entry point located
- [ ] Payroll release flow understood
- [ ] GST / CPF submission entry points noted
- [ ] System access audit log reviewed (no anomalies)

::: warning
**Never share your account.** Every HQ Admin action is fully logged in the audit trail; Boss can review at any time.
:::
