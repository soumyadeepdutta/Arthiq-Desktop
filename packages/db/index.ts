import { getConnection, initConnection } from "./connection.js";
import { runMigrations } from "./migrate.js";

export { getConnection, initConnection } from "./connection.js";
export type { DuckDBConnection } from "./connection.js";
export { runMigrations, resetAllData } from "./migrate.js";
export * from "./types.js";
export * from "./repositories/accounts.repository.js";
export * from "./repositories/emails.repository.js";
export * from "./repositories/transactions.repository.js";
export * from "./repositories/categories.repository.js";
export * from "./repositories/merchants.repository.js";
export * from "./repositories/reports.repository.js";
export * from "./repositories/sync_state.repository.js";

/**
 * Initialize the database: create directory, open connection, run migrations.
 * Call once at app startup (e.g. from Electron main with app.getPath("userData")).
 */
export async function initDb(dataDir: string): Promise<void> {
  await initConnection(dataDir);
  const conn = getConnection();
  await runMigrations(conn);
}
