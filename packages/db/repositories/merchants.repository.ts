import type { DuckDBConnection } from "@duckdb/node-api";
import type { MerchantRow } from "../types.js";

function rowFromRecord(r: Record<string, unknown>): MerchantRow {
  return {
    id: Number(r.id),
    name: String(r.name),
  };
}

/**
 * Get merchant by name, or create and return. Idempotent for same name.
 */
export async function getOrCreateByName(
  conn: DuckDBConnection,
  name: string
): Promise<MerchantRow> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM merchants WHERE name = $1 LIMIT 1`,
    [name]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length > 0) return rowFromRecord(rows[0]);
  await conn.run(`INSERT INTO merchants (name) VALUES ($1)`, [name]);
  const reader2 = await conn.runAndReadAll(
    `SELECT * FROM merchants WHERE name = $1 LIMIT 1`,
    [name]
  );
  const rows2 = reader2.getRowObjects() as Record<string, unknown>[];
  if (rows2.length === 0) throw new Error("getOrCreateByName: inserted row not found");
  return rowFromRecord(rows2[0]);
}
