# Arthiq – Classifier Contract

This document defines the ONLY allowed interaction
between Arthiq and the transaction classifier.

Violation of this contract is a bug.

---

## 1. Classifier Responsibilities

The classifier is used ONLY for:
- Transaction category classification
- Merchant name normalization

The classifier must NEVER:
- Parse amounts
- Infer dates
- Modify currency
- Override rule-based logic
- Invent data
- Change financial values

---

## 2. Model Architecture

- **Type**: LightGBM gradient boosting classifier
- **Format**: ONNX (Open Neural Network Exchange)
- **Runtime**: ONNX Runtime (Node.js bindings)
- **Location**: Bundled with application (no downloads)
- **Inference**: Local, deterministic, offline

---

## 3. Input Contract

The classifier receives ONLY:

- merchant_raw (string)
- description (string)
- amount (number)
- currency (string)
- transaction_type (EXPENSE | INCOME | REFUND)

No email metadata is allowed.

---

## 4. Feature Extraction

Before inference:
- Extract features from transaction fields
- Normalize text inputs
- Encode categorical variables
- Prepare feature vector matching model expectations

Feature extraction is deterministic and reversible.

---

## 5. Output Contract (STRICT)

The classifier MUST return valid JSON ONLY.

```json
{
  "merchant_normalized": "string",
  "category": "string",
  "confidence": number
}
```

No markdown.
No explanation.
No extra fields.

---

## 6. Allowed Categories (ENUM)

- Food
- Travel
- Rent
- Utilities
- Shopping
- Subscriptions
- Healthcare
- Education
- Investment
- Fees
- Transfers
- Income
- Other

Unknown → Other with confidence ≤ 40.

---

## 7. Confidence Rules

- Range: 0–100
- ≥ 80: well-known merchant pattern
- 50–79: partial match
- < 50: ambiguous
- Never return > 90 unless extremely certain.

---

## 8. Determinism

- Same input → same output (always)
- No randomness in inference
- No creative rewriting
- Fully reproducible results

---

## 9. Data Integrity

The classifier must NOT:

- Invent merchant names
- Guess categories from amount alone
- Expand abbreviations incorrectly

If unsure:

- Preserve merchant
- Use category = "Other"
- Set confidence ≤ 40

---

## 10. Failure Handling

If output is:

- Invalid JSON
- Unknown category
- Missing fields
- Model inference error

Then:

- Discard classifier result
- Fallback to rule-based logic
- Log locally
- Original transaction data remains unchanged

---

## 11. Reversibility

- Classifier output is a suggestion only
- Original transaction data is never mutated
- Classifier can be re-run safely
- Users can override any classification
- Reprocessing does not lose data

---

## 12. Constraints

- ❌ NO LLM usage
- ❌ NO Python runtime required
- ❌ NO external model downloads
- ❌ NO internet dependency
- ✅ ONLY ONNX-based inference
- ✅ Deterministic, explainable ML only
