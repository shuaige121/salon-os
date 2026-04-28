---
title: FAQ
description: Top 10 questions for HQ Admin
---

# HQ Admin · FAQ

## Q1: A store hasn't submitted daily close for 2 days — what do I do?

Call the Store Manager. If no response, contact Boss. System cannot force a retrospective close; only the Store Manager can submit. For confirmed exceptional circumstances, HQ Admin can annotate and temporarily waive.

## Q2: CPF submission rejected — how to correct?

1. Download CPF Board rejection report
2. Identify error code (common: NRIC mismatch, incorrect employment type)
3. Correct staff record in system
4. Re-generate CFF file → re-submit
5. Document correction reason in audit trail

## Q3: Staff payroll dispute exceeded Store Manager's SLA?

Menu → Payroll Disputes → find dispute → take over → review system data (attendance + commission) → render final decision with written notes → create adjustment journal entry if approved (system generates audit trail).

## Q4: How do I view a specific store's full transaction log for a date range?

Reports → Transaction Details → select store + date range → export CSV or view in-browser. All transactions include dual-sign records, payment method, and operating staff.

## Q5: How do I access NRIC / FIN information?

Menu → Staff Record → find staff → "View NRIC / FIN" → 2FA challenge → Face ID / fingerprint → decrypted info displayed (session only, auto-hidden after 30 minutes). Access is logged in audit trail.

::: warning
NRIC / FIN is personal data. Access only when compliance-necessary. Do not screenshot or forward.
:::

## Q6: How do I batch-create accounts for a new store opening?

Menu → Staff Management → Bulk Import → download CSV template → fill in staff data → upload → system creates all accounts and sends temporary passwords.

## Q7: GST rate is changing — how do I update the system?

Settings → Tax Configuration → GST Rate → enter new rate + effective date. System uses new rate from that date forward; historical transactions are unchanged.

## Q8: How do I immediately lock a suspected compromised account?

Menu → Staff Management → find account → "Lock Now". System immediately terminates all active sessions; account cannot log in until unlocked.

## Q9: What reports go to whom each month?

| Report | Recipients | Format |
|--------|-----------|--------|
| P&L Summary | Boss (Joe) + Amy | PDF |
| Payroll Detail | Finance + Store Managers | Encrypted CSV |
| CPF Submission Confirmation | HR file | System archive |
| GST Submission Confirmation | Finance | System archive |

## Q10: System is down / data anomaly — response flow?

1. Screenshot errors + access logs
2. Notify all Store Managers to switch to manual mode
3. Check Cloudflare status page (`cloudflarestatus.com`)
4. Outage > 2 hours: notify Boss
5. After restoration: verify manual record completeness for all stores
