import type { DuckDBConnection } from "@duckdb/node-api";

export interface SyncStateRow {
  account_id: string;
  last_sync_at: string | null;
  cursor: string | null;
}

function rowFromRecord(r: Record<string, unknown>): SyncStateRow {
  return {
    account_id: String(r.account_id),
    last_sync_at: r.last_sync_at != null ? String(r.last_sync_at) : null,
    cursor: r.cursor != null ? String(r.cursor) : null,
  };
}

export async function getSyncState(
  conn: DuckDBConnection,
  accountId: string
): Promise<SyncStateRow | null> {
  const reader = await conn.runAndReadAll(
    `SELECT account_id, last_sync_at, cursor FROM sync_state WHERE account_id = $1`,
    [accountId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) return null;
  return rowFromRecord(rows[0]);
}

export async function upsertSyncState(
  conn: DuckDBConnection,
  params: {
    accountId: string;
    lastSyncAt: string | null;
    cursor?: string | null;
  }
): Promise<void> {
  await conn.run(`DELETE FROM sync_state WHERE account_id = $1`, [
    params.accountId,
  ]);
  await conn.run(
    `INSERT INTO sync_state (account_id, last_sync_at, cursor)
     VALUES ($1, $2, $3)`,
    [params.accountId, params.lastSyncAt, params.cursor ?? null]
  );
}
