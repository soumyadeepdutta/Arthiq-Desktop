import type { DuckDBConnection } from "@duckdb/node-api";

async function run(conn: DuckDBConnection, sql: string): Promise<void> {
  await conn.run(sql);
}

/**
 * Run all migrations: create tables and indexes if not exists, seed categories when empty.
 * Idempotent; safe to call multiple times.
 */
export async function runMigrations(conn: DuckDBConnection): Promise<void> {
  await run(conn, `CREATE SEQUENCE IF NOT EXISTS accounts_id_seq START 1`);
  await run(conn, `CREATE SEQUENCE IF NOT EXISTS emails_raw_id_seq START 1`);
  await run(conn, `CREATE SEQUENCE IF NOT EXISTS transactions_id_seq START 1`);
  await run(conn, `CREATE SEQUENCE IF NOT EXISTS merchants_id_seq START 1`);

  await run(
    conn,
    `CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY DEFAULT nextval('accounts_id_seq'),
      account_id VARCHAR UNIQUE NOT NULL,
      provider VARCHAR NOT NULL,
      email VARCHAR NOT NULL,
      status VARCHAR NOT NULL,
      created_at TIMESTAMP DEFAULT current_timestamp
    )`
  );
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_accounts_account_id ON accounts(account_id)`);

  await run(
    conn,
    `CREATE TABLE IF NOT EXISTS emails_raw (
      id INTEGER PRIMARY KEY DEFAULT nextval('emails_raw_id_seq'),
      account_id VARCHAR NOT NULL,
      provider VARCHAR NOT NULL DEFAULT '',
      message_id VARCHAR NOT NULL,
      content_hash VARCHAR,
      raw_payload TEXT NOT NULL,
      received_at TIMESTAMP NOT NULL
    )`
  );

  const hasProvider = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'emails_raw' AND column_name = 'provider' LIMIT 1`
  );
  const providerRows = hasProvider.getRowObjects();
  if (providerRows.length === 0) {
    await run(conn, `ALTER TABLE emails_raw ADD COLUMN provider VARCHAR`);
    await run(conn, `ALTER TABLE emails_raw ADD COLUMN content_hash VARCHAR`);
    await run(
      conn,
      `UPDATE emails_raw SET provider = (SELECT provider FROM accounts WHERE accounts.account_id = emails_raw.account_id LIMIT 1) WHERE provider IS NULL OR provider = ''`
    );
  }

  await run(conn, `DROP INDEX IF EXISTS idx_emails_raw_message_id`);
  await run(conn, `CREATE UNIQUE INDEX IF NOT EXISTS idx_emails_raw_provider_message_id ON emails_raw(provider, message_id)`);
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_emails_raw_account_id ON emails_raw(account_id)`);

  // Categories: support old schema (id, code) and new schema (id uuid, name, icon, color, timestamps)
  const categoriesTableExists = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.tables WHERE table_name = 'categories' LIMIT 1`
  );
  const hasCategories = (categoriesTableExists.getRowObjects() as unknown[]).length > 0;
  const hasOldCategoriesSchema =
    hasCategories &&
    (await conn.runAndReadAll(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'categories' AND column_name = 'code' LIMIT 1`
    )).getRowObjects().length > 0;

  if (!hasCategories) {
    await run(
      conn,
      `CREATE TABLE categories (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR UNIQUE NOT NULL,
        icon VARCHAR,
        color VARCHAR,
        created_at TIMESTAMP DEFAULT current_timestamp,
        updated_at TIMESTAMP DEFAULT current_timestamp
      )`
    );
    await run(conn, `CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name)`);
    await seedDefaultCategories(conn);
  } else if (hasOldCategoriesSchema) {
    await migrateCategoriesToNewSchema(conn);
  } else {
    const countReader = await conn.runAndReadAll("SELECT COUNT(*) AS cnt FROM categories");
    const count = Number((countReader.getRowObjects() as { cnt: unknown }[])[0]?.cnt ?? 0);
    if (count === 0) await seedDefaultCategories(conn);
  }

  await run(
    conn,
    `CREATE TABLE IF NOT EXISTS merchants (
      id INTEGER PRIMARY KEY DEFAULT nextval('merchants_id_seq'),
      name VARCHAR NOT NULL
    )`
  );
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_merchants_name ON merchants(name)`);

  await run(
    conn,
    `CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY DEFAULT nextval('transactions_id_seq'),
      email_id INTEGER NOT NULL,
      amount DECIMAL(18,2) NOT NULL,
      date DATE NOT NULL,
      category_id VARCHAR(36),
      merchant_id INTEGER,
      created_at TIMESTAMP DEFAULT current_timestamp
    )`
  );
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date)`);
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_transactions_email_id ON transactions(email_id)`);
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_transactions_merchant_id ON transactions(merchant_id)`);
  // Do not create index on category_id: DuckDB can convert UPDATE to DELETE+INSERT when updating
  // an indexed column, causing "Duplicate key violates primary key constraint". Drop if present from older migrations.
  await run(conn, `DROP INDEX IF EXISTS idx_transactions_category_id`);

  // Add classifier fields to transactions table if they don't exist
  const hasCategorySuggestion = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'category_suggestion' LIMIT 1`
  );
  const categorySuggestionRows = hasCategorySuggestion.getRowObjects();
  if (categorySuggestionRows.length === 0) {
    await run(conn, `ALTER TABLE transactions ADD COLUMN category_suggestion VARCHAR`);
    await run(conn, `ALTER TABLE transactions ADD COLUMN classifier_confidence DECIMAL(5,2)`);
    await run(conn, `ALTER TABLE transactions ADD COLUMN model_version VARCHAR`);
  }

  // Add category_ai and category_user fields to transactions table if they don't exist
  const hasCategoryAi = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'category_ai' LIMIT 1`
  );
  const categoryAiRows = hasCategoryAi.getRowObjects();
  if (categoryAiRows.length === 0) {
    await run(conn, `ALTER TABLE transactions ADD COLUMN category_ai VARCHAR`);
  }

  const hasCategoryUser = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'category_user' LIMIT 1`
  );
  const categoryUserRows = hasCategoryUser.getRowObjects();
  if (categoryUserRows.length === 0) {
    await run(conn, `ALTER TABLE transactions ADD COLUMN category_user VARCHAR`);
  }

  await run(
    conn,
    `CREATE TABLE IF NOT EXISTS sync_state (
      account_id VARCHAR PRIMARY KEY,
      last_sync_at TIMESTAMP,
      cursor VARCHAR
    )`
  );

}

/**
 * Delete all data and re-seed default categories. All-or-nothing; throws on any failure.
 * Order: transactions → emails_raw → sync_state → accounts → merchants → categories → seed defaults.
 */
export async function resetAllData(conn: DuckDBConnection): Promise<void> {
  await run(conn, `DELETE FROM transactions`);
  await run(conn, `DELETE FROM emails_raw`);
  await run(conn, `DELETE FROM sync_state`);
  await run(conn, `DELETE FROM accounts`);
  await run(conn, `DELETE FROM merchants`);
  await run(conn, `DELETE FROM categories`);
  await seedDefaultCategories(conn);
}

const DEFAULT_CATEGORY_UUIDS = [
  "a0000001-0001-4000-8000-000000000001", // Food
  "a0000002-0002-4000-8000-000000000002", // Travel
  "a0000003-0003-4000-8000-000000000003", // Shopping
  "a0000004-0004-4000-8000-000000000004", // Bills
  "a0000005-0005-4000-8000-000000000005", // Transfers
  "a0000006-0006-4000-8000-000000000006", // Income
] as const;

async function seedDefaultCategories(conn: DuckDBConnection): Promise<void> {
  const defaults: { id: string; name: string; icon: string | null }[] = [
    { id: DEFAULT_CATEGORY_UUIDS[0], name: "Food", icon: "food" },
    { id: DEFAULT_CATEGORY_UUIDS[1], name: "Travel", icon: "travel" },
    { id: DEFAULT_CATEGORY_UUIDS[2], name: "Shopping", icon: "cart" },
    { id: DEFAULT_CATEGORY_UUIDS[3], name: "Bills", icon: "bill" },
    { id: DEFAULT_CATEGORY_UUIDS[4], name: "Transfers", icon: "transfer" },
    { id: DEFAULT_CATEGORY_UUIDS[5], name: "Income", icon: "wallet" },
  ];
  for (const row of defaults) {
    await conn.run(
      `INSERT INTO categories (id, name, icon, color, created_at, updated_at) VALUES ($1, $2, $3, NULL, current_timestamp, current_timestamp)`,
      [row.id, row.name, row.icon]
    );
  }
}

async function migrateCategoriesToNewSchema(conn: DuckDBConnection): Promise<void> {
  // Drop and recreate: remove all category dependencies, drop old tables, create new categories.
  // Existing transactions lose category assignment (uncategorized). No data migration.
  await run(conn, `DROP INDEX IF EXISTS idx_transactions_category_id`);
  await run(conn, `DROP INDEX IF EXISTS idx_transactions_date`);
  await run(conn, `DROP INDEX IF EXISTS idx_transactions_email_id`);
  await run(conn, `DROP INDEX IF EXISTS idx_transactions_merchant_id`);
  const hasCategoryId = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'category_id' LIMIT 1`
  );
  if (hasCategoryId.getRowObjects().length > 0) {
    await run(conn, `ALTER TABLE transactions DROP COLUMN category_id`);
  }
  const hasCategoryIdNew = await conn.runAndReadAll(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'category_id_new' LIMIT 1`
  );
  if (hasCategoryIdNew.getRowObjects().length > 0) {
    await run(conn, `ALTER TABLE transactions DROP COLUMN category_id_new`);
  }
  await run(conn, `DROP TABLE IF EXISTS categories`);
  await run(conn, `DROP TABLE IF EXISTS categories_new`);
  await run(
    conn,
    `CREATE TABLE categories (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR UNIQUE NOT NULL,
      icon VARCHAR,
      color VARCHAR,
      created_at TIMESTAMP DEFAULT current_timestamp,
      updated_at TIMESTAMP DEFAULT current_timestamp
    )`
  );
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name)`);
  await seedDefaultCategories(conn);
  await run(conn, `ALTER TABLE transactions ADD COLUMN category_id VARCHAR(36)`);
  // Omit idx_transactions_category_id to avoid DuckDB UPDATE duplicate-key (see runMigrations comment).
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date)`);
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_transactions_email_id ON transactions(email_id)`);
  await run(conn, `CREATE INDEX IF NOT EXISTS idx_transactions_merchant_id ON transactions(merchant_id)`);
}
