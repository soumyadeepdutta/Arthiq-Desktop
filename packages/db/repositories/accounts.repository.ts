import type { DuckDBConnection } from "@duckdb/node-api";
import type { AccountRow } from "../types.js";

function rowFromRecord(r: Record<string, unknown>): AccountRow {
  return {
    id: Number(r.id),
    account_id: String(r.account_id),
    provider: String(r.provider),
    email: String(r.email),
    status: String(r.status),
    created_at: String(r.created_at),
  };
}

export async function createAccount(
  conn: DuckDBConnection,
  params: { accountId: string; provider: string; email: string; status: string }
): Promise<AccountRow> {
  await conn.run(
    `INSERT INTO accounts (account_id, provider, email, status) VALUES ($1, $2, $3, $4)`,
    [params.accountId, params.provider, params.email, params.status]
  );
  const reader = await conn.runAndReadAll(
    `SELECT * FROM accounts WHERE account_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [params.accountId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) throw new Error("createAccount: inserted row not found");
  return rowFromRecord(rows[0]);
}

export async function listAccounts(conn: DuckDBConnection): Promise<AccountRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM accounts ORDER BY created_at`
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(rowFromRecord);
}

export async function updateAccountStatus(
  conn: DuckDBConnection,
  accountId: string,
  status: string
): Promise<void> {
  await conn.run(`UPDATE accounts SET status = $1 WHERE account_id = $2`, [
    status,
    accountId,
  ]);
}

export async function deleteAccount(
  conn: DuckDBConnection,
  accountId: string
): Promise<void> {
  await conn.run(`DELETE FROM accounts WHERE account_id = $1`, [accountId]);
}
