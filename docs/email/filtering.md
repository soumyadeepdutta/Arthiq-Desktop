# Arthiq – Email Filtering Rules (India-Specific)

This document defines how transactional emails are identified
before parsing or AI processing.

**Goal:**

- Maximize true positives
- Minimize noise
- Prefer precision over recall

---

## 1. Filtering Pipeline

Emails pass through the following stages:

Sender → Subject → Body → Amount → Confidence Score

Failure at any mandatory stage discards the email.

---

## 2. Sender Rules (Highest Weight)

### Bank Domains (Examples)
- hdfcbank.net
- icicibank.com
- axisbank.com
- sbi.co.in
- kotak.com

### Wallets / UPI
- google.com (Google Pay)
- phonepe.com
- paytm.com
- amazon.in (Amazon Pay)

### Payment Gateways
- razorpay.com
- payu.in
- stripe.com

Sender match = strong signal.

---

## 3. Subject Keywords

### Positive Keywords

```shell
debited, credited, spent, paid, transaction,
payment, upi, inr, rs, ₹
```

### Negative Keywords (Discard)

```shell
statement, newsletter, offer, reward,
cashback, promotion
```

---

## 4. Body Keywords

Presence of any of the following increases confidence:

```
UTR
UPI Ref
Txn ID
Avl Bal
A/C
Card ending
POS
```

---

## 5. Amount Detection (Mandatory)

```yaml
Regex:
    (INR|Rs.?|₹)\s?([\d,]+(.\d{1,2})?)
```

If no amount is detected:
- Email MUST be discarded

---

## 6. Transaction Type Detection (Rule-Based)

| Pattern | Type |
| --- | --- |
| debited, spent | EXPENSE |
| credited, received | INCOME |
| refund | REFUND |
| reversal | REVERSAL |

---

## 7. Confidence Scoring

| Signal | Score |
| --- | --- |
| Bank sender | +50 |
| Wallet sender | +40 |
| Subject keyword | +20 |
| Body keyword | +20 |
| Amount present | +30 |

**Threshold:**

- ≥ 60 → accepted
- < 60 → ignored

---

## 8. Notes

- Filtering happens BEFORE AI
- AI never overrides filtering decisions
- Filtering rules are deterministic and auditable