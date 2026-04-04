import type { DuckDBConnection } from "@duckdb/node-api";
import type { CategoryRow } from "../types.js";
import { randomUUID } from "node:crypto";

function rowFromRecord(r: Record<string, unknown>): CategoryRow {
  return {
    id: String(r.id),
    name: String(r.name),
    icon: r.icon != null ? String(r.icon) : null,
    color: r.color != null ? String(r.color) : null,
    created_at: r.created_at != null ? String(r.created_at) : "",
    updated_at: r.updated_at != null ? String(r.updated_at) : "",
  };
}

export async function listCategories(conn: DuckDBConnection): Promise<CategoryRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM categories ORDER BY name`
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map(rowFromRecord);
}

export async function getCategoryById(
  conn: DuckDBConnection,
  id: string
): Promise<CategoryRow | null> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM categories WHERE id = $1 LIMIT 1`,
    [id]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) return null;
  return rowFromRecord(rows[0]);
}

export async function getCategoryByName(
  conn: DuckDBConnection,
  name: string
): Promise<CategoryRow | null> {
  const reader = await conn.runAndReadAll(
    `SELECT * FROM categories WHERE name = $1 LIMIT 1`,
    [name]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  if (rows.length === 0) return null;
  return rowFromRecord(rows[0]);
}

export async function createCategory(
  conn: DuckDBConnection,
  params: { name: string; icon?: string | null; color?: string | null }
): Promise<CategoryRow> {
  const id = randomUUID();
  const name = params.name.trim();
  const icon = params.icon?.trim() ?? null;
  const color = params.color?.trim() ?? null;
  await conn.run(
    `INSERT INTO categories (id, name, icon, color, created_at, updated_at) VALUES ($1, $2, $3, $4, current_timestamp, current_timestamp)`,
    [id, name, icon, color]
  );
  const got = await getCategoryById(conn, id);
  if (!got) throw new Error("createCategory: inserted row not found");
  return got;
}

export async function updateCategory(
  conn: DuckDBConnection,
  id: string,
  params: { name?: string; icon?: string | null; color?: string | null }
): Promise<CategoryRow> {
  const existing = await getCategoryById(conn, id);
  if (!existing) throw new Error(`Category not found: ${id}`);
  const name = params.name !== undefined ? params.name.trim() : existing.name;
  const icon = params.icon !== undefined ? (params.icon?.trim() ?? null) : existing.icon;
  const color = params.color !== undefined ? (params.color?.trim() ?? null) : existing.color;
  await conn.run(
    `UPDATE categories SET name = $1, icon = $2, color = $3, updated_at = current_timestamp WHERE id = $4`,
    [name, icon, color, id]
  );
  const got = await getCategoryById(conn, id);
  if (!got) throw new Error("updateCategory: row not found after update");
  return got;
}

export async function deleteCategory(
  conn: DuckDBConnection,
  id: string
): Promise<void> {
  await conn.run(`DELETE FROM categories WHERE id = $1`, [id]);
}

export async function countTransactionsByCategoryId(
  conn: DuckDBConnection,
  categoryId: string
): Promise<number> {
  const reader = await conn.runAndReadAll(
    `SELECT COUNT(*) AS cnt FROM transactions WHERE category_id = $1`,
    [categoryId]
  );
  const rows = reader.getRowObjects() as { cnt: unknown }[];
  return Number(rows[0]?.cnt ?? 0);
}
