import type { DuckDBConnection } from "@duckdb/node-api";

/** Expense-only: amount < 0. Results use positive totals (SUM(ABS(amount))). */

export interface CategoryBreakdownRow {
  category: string;
  totalAmount: number;
  icon: string | null;
}

export interface MonthlyTrendRow {
  month: string;
  totalAmount: number;
}

export interface YearOverYearRow {
  year: number;
  totalAmount: number;
}

export interface TopMerchantsRow {
  merchant: string;
  totalAmount: number;
}

export interface CategoryBreakdownParams {
  from?: string;
  to?: string;
}

function defaultCurrentYear(): { from: string; to: string } {
  const y = new Date().getFullYear();
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

function parseDate(s: string): Date | null {
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Category breakdown: group by category_user, sum expense amounts in date range.
 * Uses category_user as label; joins categories for icon. Only categories with spend.
 */
export async function getCategoryBreakdown(
  conn: DuckDBConnection,
  params?: CategoryBreakdownParams
): Promise<CategoryBreakdownRow[]> {
  const { from, to } = params?.from && params?.to
    ? { from: params.from, to: params.to }
    : defaultCurrentYear();
  const reader = await conn.runAndReadAll(
    `SELECT
       COALESCE(t.category_user, 'Uncategorized') AS category,
       c.icon AS icon,
       SUM(ABS(t.amount)) AS total_amount
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE t.amount < 0
       AND t.date >= CAST($1 AS DATE)
       AND t.date <= CAST($2 AS DATE)
     GROUP BY COALESCE(t.category_user, 'Uncategorized'), c.icon
     ORDER BY total_amount DESC`,
    [from, to]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map((r) => ({
    category: String(r.category),
    totalAmount: Number(r.total_amount),
    icon: r.icon != null ? String(r.icon) : null,
  }));
}

export interface MonthlyTrendParams {
  from?: string;
  to?: string;
}

function last12Months(): { from: string; to: string; months: string[] } {
  const now = new Date();
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const from = months[0] + "-01";
  const last = months[11];
  const lastDayOfMonth = new Date(parseInt(last.slice(0, 4), 10), parseInt(last.slice(5, 7), 10), 0);
  const to = `${last.slice(0, 4)}-${String(lastDayOfMonth.getMonth() + 1).padStart(2, "0")}-${String(lastDayOfMonth.getDate()).padStart(2, "0")}`;
  return { from, to, months };
}

/**
 * Monthly trend: group by YYYY-MM, sum expenses. Returns exactly 12 points; missing months = 0.
 */
export async function getMonthlyTrend(
  conn: DuckDBConnection,
  params?: MonthlyTrendParams
): Promise<MonthlyTrendRow[]> {
  const { from, to, months } = params?.from && params?.to
    ? (() => {
        const fromDate = parseDate(params.from);
        const toDate = parseDate(params.to);
        if (!fromDate || !toDate || fromDate > toDate) return last12Months();
        const list: string[] = [];
        const cur = new Date(fromDate.getFullYear(), fromDate.getMonth(), 1);
        const end = new Date(toDate.getFullYear(), toDate.getMonth(), 1);
        while (cur <= end && list.length < 24) {
          list.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}`);
          cur.setMonth(cur.getMonth() + 1);
        }
        const from = params.from!;
        const to = params.to!;
        return { from, to, months: list.length > 0 ? list : last12Months().months };
      })()
    : last12Months();

  const reader = await conn.runAndReadAll(
    `SELECT
       strftime(t.date, '%Y-%m') AS month,
       SUM(ABS(t.amount)) AS total_amount
     FROM transactions t
     WHERE t.amount < 0
       AND t.date >= CAST($1 AS DATE)
       AND t.date <= CAST($2 AS DATE)
     GROUP BY strftime(t.date, '%Y-%m')
     ORDER BY month`,
    [from, to]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  const byMonth = new Map<string, number>();
  for (const r of rows) {
    byMonth.set(String(r.month), Number(r.total_amount));
  }
  return months.map((month) => ({
    month,
    totalAmount: byMonth.get(month) ?? 0,
  }));
}

/**
 * Year-over-year: group by year, sum expenses. Only years with data.
 */
export async function getYearOverYear(conn: DuckDBConnection): Promise<YearOverYearRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT
       CAST(strftime(t.date, '%Y') AS INTEGER) AS year,
       SUM(ABS(t.amount)) AS total_amount
     FROM transactions t
     WHERE t.amount < 0
     GROUP BY strftime(t.date, '%Y')
     ORDER BY year`
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map((r) => ({
    year: Number(r.year),
    totalAmount: Number(r.total_amount),
  }));
}

/**
 * Top merchants by expense total. Excludes null/empty merchant name; limit applied.
 */
export async function getTopMerchants(
  conn: DuckDBConnection,
  limit: number = 5
): Promise<TopMerchantsRow[]> {
  const clamped = Math.max(1, Math.min(20, Math.floor(limit)));
  const reader = await conn.runAndReadAll(
    `SELECT
       m.name AS merchant,
       SUM(ABS(t.amount)) AS total_amount
     FROM transactions t
     INNER JOIN merchants m ON t.merchant_id = m.id
     WHERE t.amount < 0
       AND TRIM(m.name) != ''
     GROUP BY m.name
     ORDER BY total_amount DESC
     LIMIT $1`,
    [clamped]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map((r) => ({
    merchant: String(r.merchant),
    totalAmount: Number(r.total_amount),
  }));
}

export interface MonthlySummaryParams {
  from: string;
  to: string;
}

export interface MonthlySummaryRow {
  totalAmount: number;
  transactionCount: number;
}

/**
 * Monthly summary: total expense amount and transaction count in date range (expense-only).
 */
export async function getMonthlySummary(
  conn: DuckDBConnection,
  params: MonthlySummaryParams
): Promise<MonthlySummaryRow> {
  const reader = await conn.runAndReadAll(
    `SELECT
       COALESCE(SUM(ABS(t.amount)), 0) AS total_amount,
       COUNT(*) AS transaction_count
     FROM transactions t
     WHERE t.amount < 0
       AND t.date >= CAST($1 AS DATE)
       AND t.date <= CAST($2 AS DATE)`,
    [params.from, params.to]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  const r = rows[0];
  return {
    totalAmount: r != null ? Number(r.total_amount) : 0,
    transactionCount: r != null ? Number(r.transaction_count) : 0,
  };
}

export interface DailyTrendParams {
  from: string;
  to: string;
}

export interface DailyTrendRow {
  date: string;
  totalAmount: number;
}

/**
 * Daily trend: one row per day in range with expense total. Missing days not included (caller fills zeros).
 */
export async function getDailyTrend(
  conn: DuckDBConnection,
  params: DailyTrendParams
): Promise<DailyTrendRow[]> {
  const reader = await conn.runAndReadAll(
    `SELECT
       t.date AS date,
       SUM(ABS(t.amount)) AS total_amount
     FROM transactions t
     WHERE t.amount < 0
       AND t.date >= CAST($1 AS DATE)
       AND t.date <= CAST($2 AS DATE)
     GROUP BY t.date
     ORDER BY t.date`,
    [params.from, params.to]
  );
  const rows = reader.getRowObjects() as Record<string, unknown>[];
  return rows.map((r) => ({
    date: String(r.date),
    totalAmount: Number(r.total_amount),
  }));
}
