# Feature Extraction Contract – Transaction Classifier

This document defines the **exact feature schema** used by the
LightGBM → ONNX transaction categorization model.

This file is the **single source of truth**.
Any change here REQUIRES retraining the model.

---

## Overview

- Model type: LightGBM (exported to ONNX)
- Task: Transaction category classification
- Inference runtime: Electron (Node.js via onnxruntime-node)
- Feature vector: **fixed-length, ordered, numeric**

---

## Feature Vector Rules (NON-NEGOTIABLE)

- Features MUST be generated in the **exact order** listed below
- Feature count MUST match the model’s expected input size
- Missing values MUST be filled with documented defaults
- No dynamic or inferred features at runtime
- No feature engineering changes without retraining

---

## Feature List (Ordered)

| Index | Feature Name | Type | Description | Default |
|-----:|-------------|------|-------------|---------|
| 0 | amount | float | Transaction amount (absolute value) | 0.0 |
| 1 | is_expense | int | 1 if EXPENSE, 0 if INCOME | 0 |
| 2 | merchant_hash | int | Stable hash of normalized merchant | 0 |
| 3 | description_hash | int | Stable hash of description text | 0 |
| 4 | has_upi | int | 1 if UPI reference detected | 0 |
| 5 | has_card | int | 1 if card reference detected | 0 |
| 6 | has_bank | int | 1 if bank reference detected | 0 |
| 7 | hour_of_day | int | Hour from transaction date (0–23) | 0 |
| 8 | day_of_week | int | 0=Mon … 6=Sun | 0 |

> Total features: **9**

---

## Hashing Rules

Text hashing MUST be:
- deterministic
- locale-independent
- stable across app restarts

Recommended:
- lowercase
- trim
- collapse whitespace
- hash with murmur / crc32 / fnv1a
- map to signed 32-bit int

DO NOT use:
- random hashes
- JS object hashes
- crypto hashes that exceed int32

---

## Amount Normalization

- Always use absolute value
- Currency conversion MUST be done before feature extraction
- INR is assumed at model level

---

## Feature Validation

Before inference:
- Validate feature array length
- Validate all values are finite numbers
- Fail inference if validation fails

---

## Versioning

- Model version MUST be stored alongside predictions
- Feature schema changes require:
  - retraining
  - new ONNX file
  - updated documentation

---

## Reproducibility Guarantee

Given:
- same transaction
- same feature extraction
- same model

Output MUST be identical across runs.

Any deviation is a bug.

---
