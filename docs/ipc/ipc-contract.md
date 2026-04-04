# Arthiq – IPC Contract (v1)

This document defines the IPC interface between the Electron
Renderer (UI) and Main process (backend).

All communication MUST use Electron IPC.
No HTTP servers are allowed.

---

## 1. Design Principles

- Renderer NEVER accesses filesystem, database, or network directly
- Main process owns:
  - Email sync
  - Classifier inference (ONNX)
  - Database access
- IPC methods are:
  - Explicit
  - Deterministic
  - Promise-based
- No hidden side effects

---

## 2. Naming Convention

- Namespace format:
  arthiq:<domain>:<action>

Examples:
- arthiq:email:connect
- arthiq:sync:start
- arthiq:transactions:list

---

## 3. Email Account Management

### Connect Email Account

```ts
invoke("arthiq:email:connect", {
  provider: "gmail" | "outlook"
})
```

Returns:

```json
{
  "accountId": "string",
  "email": "string"
}
```

### List Connected Accounts

```ts
invoke("arthiq:email:list")
```

Returns:

```json
[
  {
    "accountId": "string",
    "provider": "gmail | outlook",
    "email": "string",
    "status": "connected | revoked"
  }
]
```

---

## 4. Sync Operations

### Start Bulk Sync

```ts
invoke("arthiq:sync:bulk", {
  accountId: "string",
  range: "6m | 1y | 3y"
})
```

Returns:

```json
{ "status": "started" }
```

### Progress events

```ts
on("arthiq:sync:progress", {
  processed: number,
  total: number
})
```

### Incremental Sync

```ts
invoke("arthiq:sync:incremental", {
  accountId: "string"
})
```

---

## 5. Classification Operations

### Run Transaction Categorization

```ts
invoke("arthiq:classifier:categorize", {
  transactionIds?: string[]
})
```

If no IDs are passed, uncategorized transactions are processed.

Uses bundled ONNX classifier (LightGBM) for deterministic category prediction.

Returns:

```json
{ "processed": number }
```

### Get Classifier Status

```ts
invoke("arthiq:classifier:status")
```

Returns:

```json
{
  "modelLoaded": boolean,
  "modelType": "LightGBM-ONNX",
  "version": "string"
}
```

**Note**: Model is bundled with application. No download or model management operations are required.

---

## 6. Transactions & Analytics

### List Transactions

```ts
invoke("arthiq:transactions:list", {
  from?: string,
  to?: string,
  category?: string
})
```

### Get Summary

```ts
invoke("arthiq:analytics:summary", {
  period: "monthly | yearly"
})
```

### Reports (chart-ready aggregations)

All report handlers return chart-ready arrays; expense-only. See [Reports feature doc](../features/reports.md) for data source and refresh behavior.

**Category breakdown** (default: current year)

```ts
invoke("arthiq:reports:categoryBreakdown", { from?: string, to?: string })
// → Array<{ category: string, totalAmount: number, icon: string | null }>
```

**Monthly trend** (default: last 12 months; missing months = 0)

```ts
invoke("arthiq:reports:monthlyTrend", { from?: string, to?: string })
// → Array<{ month: string, totalAmount: number }>
```

**Year-over-year**

```ts
invoke("arthiq:reports:yearOverYear")
// → Array<{ year: number, totalAmount: number }>
```

**Top merchants** (limit 1–20, default 5)

```ts
invoke("arthiq:reports:topMerchants", { limit?: number })
// → Array<{ merchant: string, totalAmount: number }>
```

**Reports invalidation event** (main → renderer): when transaction or category data changes, main sends `arthiq:reports:invalidate`; renderer refetches report data.

---

## 7. Error Contract

All errors return:

```json
{
  "error": true,
  "code": "STRING_CODE",
  "message": "Human readable message"
}
```

Renderer MUST NOT assume retry safety unless explicitly stated.

---

## 8. Versioning

- This contract is v1
- Breaking changes require version bump
- Renderer and Main must match versions