import type { DuckDBConnection } from "@duckdb/node-api";
import type { EmailRawRow } from "../types.js";

export type InsertEmailRawResult =
  | { inserted: true }
  | { inserted: false; skippedReason: "provider_id" | "hash" };

function rowFromRecord(r: Record<string, unknown>): EmailRawRow {
  return {
    id: Number(r.id),
    account_id: String(r.account_id),
    provider: String(r.provider ?? ""),
    message_id: String(r.message_id),
    content_hash: r.content_hash != null ? String(r.content_hash) : null,
    raw_payload: String(r.raw_payload),
    received_at: String(r.received_at),
  };
}

/**
 * Insert a raw email. Layer 2: skip if content_hash already exists. Layer 1: INSERT ON CONFLICT (provider, message_id) DO NOTHING.
 * Returns whether the row was inserted and, if skipped, the reason (hash vs provider_id).
 */
export async function insertEmailRaw(
  conn: DuckDBConnection,
  params: {
    provider: string;
    accountId: string;
    messageId: string;
    contentHash: string;
    rawPayload: string;
    receivedAt: string;
  }
): Promise<InsertEmailRawResult> {
  if (params.contentHash.length > 0) {
    const hashReader = await conn.runAndReadAll(
      `SELECT 1 FROM emails_raw WHERE content_hash = $1 LIMIT 1`,
      [params.contentHash]
    );
    const hashRows = hashReader.getRowObjects();
    if (hashRows.length > 0) {
      return { inserted: false, skippedReason: "hash" };
    }
  }

  const reader = await conn.runAndReadAll(
    `INSERT INTO emails_raw (account_id, provider, message_id, content_hash, raw_payload, received_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (provider, message_id) DO NOTHING
     RETURNING id`,
    [
      params.accountId,
      params.provider,
      params.messageId,
      params.contentHash || null,
      params.rawPayload,
      params.receivedAt,
    ]
  );
  const rows = reader.getRowObjects();
  if (rows.length > 0) return { inserted: true };
  return { inserted: false, skippedReason: "provider_id" };
}

export async function listEmailsByAccount(
  conn: DuckDBConnection,
  accountId: string
): Promise<EmailRawRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM emails_raw WHERE account_id = $1 ORDER BY received_at`,
    [accountId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(rowFromRecord);
}

/**
 * Get a raw email by its ID.
 * Returns null if email not found.
 */
export async function getEmailRawById(
  conn: DuckDBConnection,
  emailId: number
): Promise<EmailRawRow | null> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM emails_raw WHERE id = $1`,
    [emailId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) return null;
  return rowFromRecord(rows[0]);
}

/**
 * Get email id by account, provider, and message id.
 * Used after insertEmailRaw to resolve id (insert or duplicate).
 */
export async function getEmailIdByAccountProviderMessage(
  conn: DuckDBConnection,
  accountId: string,
  provider: string,
  messageId: string
): Promise<number | null> {
  const reader = await conn.runAndReadAll(
    `SELECT id FROM emails_raw WHERE account_id = $1 AND provider = $2 AND message_id = $3 LIMIT 1`,
    [accountId, provider, messageId]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) return null;
  return Number(rows[0].id);
}

/**
 * Get email id by content hash (for dedup: same content already stored).
 */
export async function getEmailIdByContentHash(
  conn: DuckDBConnection,
  contentHash: string
): Promise<number | null> {
  if (!contentHash) return null;
  const reader = await conn.runAndReadAll(
    `SELECT id FROM emails_raw WHERE content_hash = $1 LIMIT 1`,
    [contentHash]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) return null;
  return Number(rows[0].id);
}
