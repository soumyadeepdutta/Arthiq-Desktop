# Reports

Reports show user-owned financial insight from committed transactions only. No AI/ML; data comes solely from the local database.

## Data source (locked)

- **transactions** table
- **categories** table (for category breakdown icon; display label uses `category_user`)
- **merchants** table (for top-merchants merchant name only)

Rules:

- Include only transactions that exist in the DB (user-approved/committed).
- Exclude deleted transactions (physical delete; no soft-delete filter needed).
- Use **category_user** as the source of truth for category display.
- All report aggregations filter **expense only** (`amount < 0`); amounts are reported as positive (e.g. `SUM(ABS(amount))`).

## Report types

| Report            | Default range        | Output shape                          | Notes                                                |
|-------------------|----------------------|----------------------------------------|------------------------------------------------------|
| Category breakdown| Current year         | `{ category, totalAmount, icon? }[]`   | Only categories with spend; uncategorized as one slice. |
| Monthly trend     | Last 12 calendar months | `{ month: YYYY-MM, totalAmount }[]` | Exactly 12 points; missing months = 0.               |
| Year-over-year    | All years with data  | `{ year, totalAmount }[]`             | Only years that have expense data.                   |
| Top merchants     | Top 5 (configurable 1–20) | `{ merchant, totalAmount }[]`     | Normalized merchant name; empty/unknown skipped.    |

## Default date ranges

- **Category breakdown:** `from` = first day of current year, `to` = last day of current year.
- **Monthly trend:** Last 12 calendar months; missing months filled with zero.
- **Year-over-year:** No date filter; only years that have at least one expense transaction.

## Refresh behavior

Reports update when:

1. **On mount** – The Reports screen fetches all four datasets in parallel when the page loads.
2. **On window focus** – Refetch runs when the app/window gains focus so returning to the app shows fresh data.
3. **On data invalidation** – Main process emits `arthiq:reports:invalidate` after:
   - Sync commit (new transactions)
   - Transaction delete (single or bulk)
   - Transaction category update / clear / bulk set
   - Category update or delete (including reassignments)

The renderer subscribes to `arthiq:reports:invalidate` and refetches all report data so charts update without leaving the Reports tab.

## Performance

- All aggregation is done in the database (GROUP BY, SUM); no raw transaction list is sent to the UI.
- Queries use indexed columns: `date`, `category_id`, and (optionally) `merchant_id`.
- Responses are chart-ready arrays only; currency formatting (₹) is done in the UI.

## Related files

- **Storage:** `packages/db/repositories/reports.repository.ts` – aggregation queries.
- **IPC:** `apps/desktop/main/ipc/reports.ipc.ts` – handlers; invalidation emitted from transactions, categories, and interactive-sync handlers.
- **UI:** `apps/desktop/renderer/screens/Reports.tsx` – charts, loading/empty states, refetch on mount/focus/invalidate.
- **Preload:** `arthiq.reports.categoryBreakdown`, `monthlyTrend`, `yearOverYear`, `topMerchants`, `onInvalidate`.

## IPC channels (reports)

- `arthiq:reports:categoryBreakdown` – payload `{ from?, to? }`; returns category breakdown array.
- `arthiq:reports:monthlyTrend` – payload `{ from?, to? }`; returns 12 monthly points.
- `arthiq:reports:yearOverYear` – no payload; returns year-over-year array.
- `arthiq:reports:topMerchants` – payload `{ limit? }` (1–20, default 5); returns top merchants array.
- **Event:** `arthiq:reports:invalidate` – sent from main when transaction or category data changes; renderer refetches.
