import fs from "fs";
import path from "path";
import { DuckDBConnection, DuckDBInstance } from "@duckdb/node-api";

const DB_DIR = "db";
const DB_FILENAME = "arthiq.duckdb";

let instance: DuckDBInstance | null = null;
let connection: DuckDBConnection | null = null;

/**
 * Return the singleton instance (for tests). Keeps reference so connection stays valid.
 */
export function getInstance(): DuckDBInstance | null {
  return instance;
}

/**
 * Initialize the database connection. Creates the DB directory if needed and opens
 * the DuckDB file. Must be called before getConnection(). No queries are run here.
 * @param dataDir - Base directory (e.g. app.getPath("userData")); DB file will be at dataDir/db/arthiq.duckdb
 */
export async function initConnection(dataDir: string): Promise<void> {
  const dbDir = path.join(dataDir, DB_DIR);
  fs.mkdirSync(dbDir, { recursive: true });
  const dbPath = path.join(dbDir, DB_FILENAME);
  const inst = await DuckDBInstance.create(dbPath);
  const conn = await inst.connect();
  instance = inst;
  connection = conn;
}

/**
 * Return the singleton connection. Throws if initConnection() has not been called.
 */
export function getConnection(): DuckDBConnection {
  if (connection === null) {
    throw new Error("Database not initialized. Call initConnection(dataDir) first.");
  }
  return connection;
}

export type { DuckDBConnection };
