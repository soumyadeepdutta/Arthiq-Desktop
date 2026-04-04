import type { DuckDBConnection } from "@duckdb/node-api";
import type { TransactionRow } from "../types.js";

function rowFromRecord(r: Record<string, unknown>): TransactionRow {
  return {
    id: Number(r.id),
    email_id: Number(r.email_id),
    amount: Number(r.amount),
    date: String(r.date),
    category_id: r.category_id != null && r.category_id !== "" ? String(r.category_id) : null,
    merchant_id: r.merchant_id != null ? Number(r.merchant_id) : null,
    created_at: String(r.created_at),
    category_suggestion: r.category_suggestion != null ? String(r.category_suggestion) : null,
    classifier_confidence: r.classifier_confidence != null ? Number(r.classifier_confidence) : null,
    model_version: r.model_version != null ? String(r.model_version) : null,
    category_ai: r.category_ai != null ? String(r.category_ai) : null,
    category_user: r.category_user != null ? String(r.category_user) : null,
  };
}

export async function insertTransaction(
  conn: DuckDBConnection,
  params: {
    emailId: number;
    amount: number;
    date: string;
    categoryId?: string | null;
    merchantId?: number | null;
    categorySuggestion?: string | null;
    categoryUser?: string | null;
  }
): Promise<TransactionRow> {
  await conn.run(
    `INSERT INTO transactions (email_id, amount, date, category_id, merchant_id, category_suggestion, classifier_confidence, model_version, category_ai, category_user)
     VALUES ($1, $2, $3, $4, $5, $6, NULL, NULL, NULL, $7)`,
    [
      params.emailId,
      params.amount,
      params.date,
      params.categoryId ?? null,
      params.merchantId ?? null,
      params.categorySuggestion ?? null,
      params.categoryUser ?? null,
    ]
  );
  const reader = await conn.runAndReadAll(
    `SELECT * FROM transactions ORDER BY id DESC LIMIT 1`
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) throw new Error("insertTransaction: inserted row not found");
  return rowFromRecord(rows[0]);
}

export interface ListTransactionsFilters {
  from?: string;
  to?: string;
  categoryId?: string | number;
}

export async function listTransactions(
  conn: DuckDBConnection,
  filters?: ListTransactionsFilters
): Promise<TransactionRow[]> {
  const conditions: string[] = [];
  const values: (string | number)[] = [];
  let idx = 1;
  if (filters?.from) {
    conditions.push(`date >= $${idx}`);
    values.push(filters.from);
    idx++;
  }
  if (filters?.to) {
    conditions.push(`date <= $${idx}`);
    values.push(filters.to);
    idx++;
  }
  if (filters?.categoryId !== undefined) {
    conditions.push(`category_id = $${idx}`);
    values.push(
      typeof filters.categoryId === "string" ? filters.categoryId : String(filters.categoryId)
    );
    idx++;
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const reader = await conn.runAndReadAll(
    `SELECT * FROM transactions ${where} ORDER BY date DESC`,
    values
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(rowFromRecord);
}

export async function getTransactionsByEmailId(
  conn: DuckDBConnection,
  emailId: number
): Promise<TransactionRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM transactions WHERE email_id = $1`,
    [emailId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(rowFromRecord);
}

export async function deleteTransactionsByEmailIds(
  conn: DuckDBConnection,
  emailIds: string[]
): Promise<void> {
  if (emailIds.length === 0) return;
  const placeholders = emailIds.map((_, i) => `$${i + 1}`).join(", ");
  const values = emailIds.map((id) => Number(id));
  await conn.run(
    `DELETE FROM transactions WHERE email_id IN (${placeholders})`,
    values
  );
}

/**
 * Delete a single transaction by id. Does not touch emails_raw.
 */
export async function deleteTransaction(
  conn: DuckDBConnection,
  transactionId: number
): Promise<void> {
  await conn.run(`DELETE FROM transactions WHERE id = $1`, [transactionId]);
}

/**
 * Delete transactions by ids. Returns count actually deleted (only existing ids).
 * Does not touch emails_raw.
 */
export async function deleteTransactionsByIds(
  conn: DuckDBConnection,
  transactionIds: number[]
): Promise<number> {
  const ids = [...new Set(transactionIds)].filter((n) => Number.isFinite(n));
  if (ids.length === 0) return 0;
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
  const reader = await conn.runAndReadAll(
    `SELECT id FROM transactions WHERE id IN (${placeholders})`,
    ids
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  const existingIds = rows.map((r) => Number(r.id));
  if (existingIds.length === 0) return 0;
  const deletePlaceholders = existingIds.map((_, i) => `$${i + 1}`).join(", ");
  await conn.run(
    `DELETE FROM transactions WHERE id IN (${deletePlaceholders})`,
    existingIds
  );
  return existingIds.length;
}

/**
 * Set category_id and category_user for multiple transactions. Returns count updated.
 * categoryId must be a valid category id; categoryName is the display name to store in category_user.
 */
export async function bulkUpdateTransactionCategory(
  conn: DuckDBConnection,
  transactionIds: number[],
  categoryId: string,
  categoryName: string
): Promise<number> {
  const ids = [...new Set(transactionIds)].filter((n) => Number.isFinite(n));
  if (ids.length === 0) return 0;
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
  const reader = await conn.runAndReadAll(
    `SELECT id FROM transactions WHERE id IN (${placeholders})`,
    ids
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  const existingIds = rows.map((r) => Number(r.id));
  if (existingIds.length === 0) return 0;
  const updatePlaceholders = existingIds.map((_, i) => `$${i + 3}`).join(", ");
  await conn.run(
    `UPDATE transactions SET category_id = $1, category_user = $2 WHERE id IN (${updatePlaceholders})`,
    [categoryId, categoryName, ...existingIds]
  );
  return existingIds.length;
}

export interface TransactionDisplayRow {
  id: number;
  email_id: number;
  date: string;
  amount: number;
  category_id: string | null;
  category_code: string | null;
  category_ai: string | null;
  category_user: string | null;
  merchant_name: string | null;
  account_id: string | null;
}

function displayRowFromRecord(r: Record<string, unknown>): TransactionDisplayRow {
  return {
    id: Number(r.id),
    email_id: Number(r.email_id),
    date: r.date != null && r.date !== "" ? String(r.date) : "",
    amount: Number(r.amount),
    category_id: r.category_id != null && r.category_id !== "" ? String(r.category_id) : null,
    category_code: r.category_code != null ? String(r.category_code) : null,
    category_ai: null,
    category_user: r.category_user != null ? String(r.category_user) : null,
    merchant_name: r.merchant_name != null ? String(r.merchant_name) : null,
    account_id: r.account_id != null ? String(r.account_id) : null,
  };
}

/**
 * List transactions with joined merchant name, category code, and account_id for UI.
 * Uses category_user only (user-assigned category).
 */
export async function listTransactionsForDisplay(
  conn: DuckDBConnection,
  params: { limit: number; offset: number }
): Promise<TransactionDisplayRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT 
       t.id, 
       t.email_id,
       t.date, 
       t.amount, 
       t.category_id,
       t.category_user AS category_code,
       t.category_user,
       m.name AS merchant_name, 
       e.account_id
     FROM transactions t
     LEFT JOIN merchants m ON t.merchant_id = m.id
     LEFT JOIN emails_raw e ON t.email_id = e.id
     ORDER BY t.date DESC
     LIMIT $1 OFFSET $2`,
    [params.limit, params.offset]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(displayRowFromRecord);
}

/**
 * Count total number of transactions.
 */
export async function countTransactions(conn: DuckDBConnection): Promise<number> {
  const reader = await conn.runAndReadAll(`SELECT COUNT(*) AS cnt FROM transactions`);
  const rows = reader.getRowObjects() as { cnt: unknown }[];
  return Number(rows[0]?.cnt ?? 0);
}

/** Hard maximum rows for export to avoid loading unbounded data into memory. */
export const MAX_EXPORT_ROWS = 50_000;

/**
 * List transactions for export (date range). Same shape as display rows.
 * Limited to maxRows (default MAX_EXPORT_ROWS) to avoid main-thread blocking.
 */
export async function listTransactionsForExport(
  conn: DuckDBConnection,
  params: { fromDate?: string; toDate?: string; maxRows?: number }
): Promise<TransactionDisplayRow[]> {
  const conditions: string[] = [];
  const values: (string | number)[] = [];
  let idx = 1;
  if (params.fromDate) {
    conditions.push(`t.date >= CAST($${idx} AS DATE)`);
    values.push(params.fromDate);
    idx++;
  }
  if (params.toDate) {
    conditions.push(`t.date <= CAST($${idx} AS DATE)`);
    values.push(params.toDate);
    idx++;
  }
  const limit = Math.min(
    MAX_EXPORT_ROWS,
    Math.max(1, params.maxRows ?? MAX_EXPORT_ROWS)
  );
  values.push(limit);
  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const reader = await conn.runAndReadAll(
    `SELECT 
       t.id, 
       t.email_id,
       t.date, 
       t.amount, 
       t.category_id,
       t.category_user AS category_code,
       t.category_user,
       m.name AS merchant_name, 
       e.account_id
     FROM transactions t
     LEFT JOIN merchants m ON t.merchant_id = m.id
     LEFT JOIN emails_raw e ON t.email_id = e.id
     ${where}
     ORDER BY t.date ASC
     LIMIT $${idx}`,
    values
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(displayRowFromRecord);
}

/**
 * Update the user-selected category for a transaction.
 * categoryId: category uuid or null for uncategorized.
 * categoryName: display name to store in category_user (required when categoryId is set).
 */
export async function updateTransactionCategory(
  conn: DuckDBConnection,
  transactionId: number,
  categoryId: string | null,
  categoryName: string | null
): Promise<TransactionRow> {
  await conn.run(
    `UPDATE transactions SET category_id = $1, category_user = $2 WHERE id = $3`,
    [categoryId, categoryName, transactionId]
  );
  const reader = await conn.runAndReadAll(
    `SELECT * FROM transactions WHERE id = $1`,
    [transactionId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) throw new Error(`updateTransactionCategory: transaction ${transactionId} not found`);
  return rowFromRecord(rows[0]);
}

/**
 * Reassign all transactions in a category to another category, or set to uncategorized.
 * Used when deleting a category.
 */
export async function reassignTransactionsFromCategory(
  conn: DuckDBConnection,
  fromCategoryId: string,
  options: { reassignToId: string; reassignToName: string } | { setUncategorized: true }
): Promise<number> {
  const reader = await conn.runAndReadAll(
    `SELECT id FROM transactions WHERE category_id = $1`,
    [fromCategoryId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  const ids = rows.map((r) => Number(r.id));
  if (ids.length === 0) return 0;
  if ("setUncategorized" in options && options.setUncategorized) {
    await conn.run(
      `UPDATE transactions SET category_id = NULL, category_user = NULL WHERE category_id = $1`,
      [fromCategoryId]
    );
    return ids.length;
  }
  const { reassignToId, reassignToName } = options as {
    reassignToId: string;
    reassignToName: string;
  };
  await bulkUpdateTransactionCategory(conn, ids, reassignToId, reassignToName);
  return ids.length;
}
