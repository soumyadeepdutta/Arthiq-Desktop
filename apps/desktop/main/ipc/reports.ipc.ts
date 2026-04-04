import { ipcMain } from "electron";
import {
  getCategoryBreakdown,
  getMonthlyTrend,
  getYearOverYear,
  getTopMerchants,
  countTransactions,
} from "@arthiq/db";

const IPC_NAMESPACE = "arthiq";
const IS_DEV = process.env.NODE_ENV === "development" || !process.env.NODE_ENV;

function parseYYYYMMDD(s: string): Date | null {
  if (typeof s !== "string" || s.length < 10) return null;
  const d = new Date(s.slice(0, 10));
  return isNaN(d.getTime()) ? null : d;
}

export interface ReportsIpcDeps {
  getConnection: () => import("@arthiq/db").DuckDBConnection;
}

async function validateReportsConsistency(conn: import("@arthiq/db").DuckDBConnection): Promise<void> {
  if (!IS_DEV) return;
  try {
    const txCount = await countTransactions(conn);
    if (txCount === 0) {
      // If no transactions, all reports should be empty
      const [cat, monthly, year, merchants] = await Promise.all([
        getCategoryBreakdown(conn),
        getMonthlyTrend(conn),
        getYearOverYear(conn),
        getTopMerchants(conn, 5),
      ]);
      const hasData = cat.length > 0 ||
        monthly.some((m) => m.totalAmount > 0) ||
        year.length > 0 ||
        merchants.length > 0;
      if (hasData) {
        console.error("[REPORTS CONSISTENCY ERROR] Transactions count is 0 but reports have data:", {
          category: cat.length,
          monthlyNonZero: monthly.filter((m) => m.totalAmount > 0).length,
          year: year.length,
          merchants: merchants.length,
        });
      }
    }
  } catch (err) {
    // Ignore validation errors
  }
}

export function registerReportsIpc(deps: ReportsIpcDeps): void {
  const { getConnection } = deps;

  ipcMain.handle(
    `${IPC_NAMESPACE}:reports:categoryBreakdown`,
    async (
      _event,
      payload: { from?: string; to?: string }
    ): Promise<Array<{ category: string; totalAmount: number; icon: string | null }>> => {
      try {
        let from = payload?.from;
        let to = payload?.to;
        if (from != null && to != null) {
          const fromDate = parseYYYYMMDD(from);
          const toDate = parseYYYYMMDD(to);
          if (!fromDate || !toDate || fromDate > toDate) {
            const y = new Date().getFullYear();
            from = `${y}-01-01`;
            to = `${y}-12-31`;
          }
        } else {
          const y = new Date().getFullYear();
          from = `${y}-01-01`;
          to = `${y}-12-31`;
        }
        const conn = getConnection();
        const result = await getCategoryBreakdown(conn, { from, to });
        await validateReportsConsistency(conn);
        return result;
      } catch (err) {
        console.error("[reports:categoryBreakdown]", err);
        return [];
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:reports:monthlyTrend`,
    async (
      _event,
      payload: { from?: string; to?: string }
    ): Promise<Array<{ month: string; totalAmount: number }>> => {
      try {
        const conn = getConnection();
        const result = await getMonthlyTrend(conn, {
          from: payload?.from,
          to: payload?.to,
        });
        await validateReportsConsistency(conn);
        return result;
      } catch (err) {
        console.error("[reports:monthlyTrend]", err);
        return [];
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:reports:yearOverYear`,
    async (
      _event
    ): Promise<Array<{ year: number; totalAmount: number }>> => {
      try {
        const conn = getConnection();
        const result = await getYearOverYear(conn);
        await validateReportsConsistency(conn);
        return result;
      } catch (err) {
        console.error("[reports:yearOverYear]", err);
        return [];
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:reports:topMerchants`,
    async (
      _event,
      payload: { limit?: number }
    ): Promise<Array<{ merchant: string; totalAmount: number }>> => {
      try {
        const limit = payload?.limit != null
          ? Math.max(1, Math.min(20, Math.floor(Number(payload.limit))))
          : 5;
        const conn = getConnection();
        const result = await getTopMerchants(conn, limit);
        await validateReportsConsistency(conn);
        return result;
      } catch (err) {
        console.error("[reports:topMerchants]", err);
        return [];
      }
    }
  );
}
