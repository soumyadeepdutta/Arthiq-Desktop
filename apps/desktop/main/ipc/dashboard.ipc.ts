import { ipcMain } from "electron";
import {
  getMonthlySummary,
  getDailyTrend,
  getCategoryBreakdown,
} from "@arthiq/db";

const IPC_NAMESPACE = "arthiq";

export interface DashboardIpcDeps {
  getConnection: () => import("@arthiq/db").DuckDBConnection;
}

function monthToFromTo(month: string): { from: string; to: string } | null {
  if (typeof month !== "string" || month.length < 7) return null;
  const [y, m] = month.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
  const from = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0);
  const to = `${y}-${String(m).padStart(2, "0")}-${String(lastDay.getDate()).padStart(2, "0")}`;
  return { from, to };
}

function fillDailyTrend(
  from: string,
  to: string,
  rows: { date: string; totalAmount: number }[]
): { date: string; value: number }[] {
  const byDate = new Map<string, number>();
  for (const r of rows) {
    byDate.set(String(r.date).slice(0, 10), r.totalAmount);
  }
  const result: { date: string; value: number }[] = [];
  const start = new Date(from);
  const end = new Date(to);
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cur <= end) {
    const d = cur.toISOString().slice(0, 10);
    result.push({ date: d, value: byDate.get(d) ?? 0 });
    cur.setDate(cur.getDate() + 1);
  }
  return result;
}

export function registerDashboardIpc(deps: DashboardIpcDeps): void {
  const { getConnection } = deps;

  function getMonthRange(month: string | undefined): { from: string; to: string } {
    const range = monthToFromTo(month ?? "");
    if (range) return range;
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const mm = String(m).padStart(2, "0");
    const from = `${y}-${mm}-01`;
    const lastDay = new Date(y, m, 0);
    const to = `${y}-${mm}-${String(lastDay.getDate()).padStart(2, "0")}`;
    return { from, to };
  }

  ipcMain.handle(
    `${IPC_NAMESPACE}:dashboard:summary`,
    async (
      _event,
      payload: { month?: string }
    ): Promise<{ totalAmount: number; transactionCount: number }> => {
      try {
        const range = getMonthRange(payload?.month);
        const conn = getConnection();
        const result = await getMonthlySummary(conn, range);
        return result;
      } catch (err) {
        console.error("[dashboard:summary]", err);
        return { totalAmount: 0, transactionCount: 0 };
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:dashboard:trend`,
    async (
      _event,
      payload: { month?: string }
    ): Promise<Array<{ date: string; value: number }>> => {
      try {
        const range = getMonthRange(payload?.month);
        const conn = getConnection();
        const rows = await getDailyTrend(conn, range);
        return fillDailyTrend(range.from, range.to, rows);
      } catch (err) {
        console.error("[dashboard:trend]", err);
        return [];
      }
    }
  );

  /** Single handler that runs summary, trend, and categories sequentially on one connection to avoid DuckDB concurrent-use crash (unique_ptr NULL). */
  ipcMain.handle(
    `${IPC_NAMESPACE}:dashboard:data`,
    async (
      _event,
      payload: { month?: string }
    ): Promise<{
      summary: { totalAmount: number; transactionCount: number };
      trend: Array<{ date: string; value: number }>;
      categories: Array<{ name: string; value: number }>;
    }> => {
      try {
        const range = getMonthRange(payload?.month);
        const conn = getConnection();
        const summary = await getMonthlySummary(conn, range);
        const trendRows = await getDailyTrend(conn, range);
        const categoryRows = await getCategoryBreakdown(conn, range);
        const mapped = categoryRows.map((r) => ({ name: r.category, value: r.totalAmount }));
        const top5 = mapped.slice(0, 5);
        if (mapped.length > 5) {
          const rest = mapped.slice(5).reduce((s, r) => s + r.value, 0);
          top5.push({ name: "Others", value: rest });
        }
        return {
          summary,
          trend: fillDailyTrend(range.from, range.to, trendRows),
          categories: top5,
        };
      } catch (err) {
        console.error("[dashboard:data]", err);
        return {
          summary: { totalAmount: 0, transactionCount: 0 },
          trend: [],
          categories: [],
        };
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:dashboard:categories`,
    async (
      _event,
      payload: { month?: string }
    ): Promise<Array<{ name: string; value: number }>> => {
      try {
        const range = getMonthRange(payload?.month);
        const conn = getConnection();
        const rows = await getCategoryBreakdown(conn, range);
        const mapped = rows.map((r) => ({ name: r.category, value: r.totalAmount }));
        const top5 = mapped.slice(0, 5);
        if (mapped.length > 5) {
          const rest = mapped.slice(5).reduce((s, r) => s + r.value, 0);
          top5.push({ name: "Others", value: rest });
        }
        return top5;
      } catch (err) {
        console.error("[dashboard:categories]", err);
        return [];
      }
    }
  );
}
