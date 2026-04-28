---
title: Daily 9-Step Workflow
description: Cashier complete daily operations from clock-in to settlement
---

# Cashier · Daily 9-Step Workflow

> Timeline: Clock in → transactions → payment → biometric sign → settlement → clock out

### Step 1: Clock In (5 min before shift)

Mobile PWA → tap "Clock In" → scan the rotating QR code on the POS screen → wait for success message.

Late arrivals are automatically recorded at **$1/minute, capped at $60/month** (MOM compliant).

`<screenshot: Staff mobile clock-in success screen showing timestamp, replace after Track A UI confirmed>`

::: warning
Forgotten clock-in must be reported to Store Manager the same day for manual correction.
:::

### Step 2: Review Today's Schedule

Dashboard → today's appointment list and staff roster.

### Step 3: Greet Customer · Member Lookup

1. Menu → **POS**
2. Search by last 4 digits of mobile or name
3. Confirm identity (name + last 4 digits of mobile shown)
4. Check balances: Money Meal credit / Count Meal sessions remaining

`<screenshot: POS member search showing membership balance, replace after Track A UI confirmed>`

### Step 4: Create Transaction · Select Services

1. Tap "New Transaction"
2. Select staff (who is serving)
3. Add service items by name or code
4. System auto-fills prices; review total

`<screenshot: POS new transaction screen with service list and staff selector, replace after Track A UI confirmed>`

::: info
Prices cannot be changed manually. Discounts require Store Manager authorisation.
:::

### Step 5: Select Payment Method

| Method | How to process |
|--------|---------------|
| Cash | Select Cash → enter amount received → system calculates change |
| NETS | Select NETS → complete card terminal → confirm debit |
| PayNow | Select PayNow → customer scans QR on screen |
| Membership credit | Select Membership → confirm balance deduction |
| Session card | Select Session Card → confirm session deduction |
| Split payment | Select multiple methods, split amounts |

### Step 6: Biometric Sign-off

After payment, the system requests your **Face ID / fingerprint** to lock the transaction:

1. Your phone prompts biometric verification
2. Verification passes → transaction is locked
3. Transaction cannot be modified after this point

`<screenshot: Mobile biometric prompt "Please verify to confirm transaction", replace after Track A UI confirmed>`

### Step 7: Print / Send Receipt

- Tap "Print Receipt" for thermal printer output
- Or "WhatsApp Receipt" to send to customer's phone (shown only when customer has consented)

### Step 8: Member Top-up / Card Purchase (if needed)

POS → **Member Top-up** → search member → select plan → payment → biometric sign.

### Step 9: End-of-Shift Settlement

1. Menu → **Settlement**
2. Review transaction count + totals
3. Submit settlement → wait for Store Manager signature
4. Count physical cash against system total
5. Mobile PWA → Clock out

`<screenshot: Settlement submission page showing shift summary, replace after Track A UI confirmed>`

::: warning
Cash discrepancies must be reported to Store Manager immediately. Do not adjust on your own.
:::

